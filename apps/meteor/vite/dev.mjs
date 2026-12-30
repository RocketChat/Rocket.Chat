// Runs the Rocket.Chat server (with its development database unless MONGO_URL is set) and the Vite client together. The browser only
// talks to Vite (PORT, default 3000), which serves the page the server renders with
// its own client in it and proxies server routes to the server (SERVER_PORT, default 3100).
// With RC_SERVER_URL set, only Vite starts and it proxies to that server instead.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, watch } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { styleText } from 'node:util';

import { createDevLogger } from './devLog.mjs';
import { startDevMongo } from './devMongo.mjs';
import { copyLivechatWidget } from './livechat.mjs';
import { distOnlyWorkspacePackages, publicAssetWorkspacePackages } from './workspacePackages.mjs';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceRoot = join(appRoot, '../..');
const require = createRequire(import.meta.url);

const port = process.env.PORT || '3000';
const serverPort = process.env.SERVER_PORT || '3100';
const remoteServerUrl = process.env.RC_SERVER_URL;
const serverUrl = remoteServerUrl || `http://localhost:${serverPort}`;

const viteBin = join(dirname(require.resolve('vite/package.json')), 'bin/vite.js');

const isWindows = process.platform === 'win32';

const log = createDevLogger(process.stdout);

const forwardLines = (source, input, output) => {
	const lines = createInterface({ input, crlfDelay: Infinity });
	lines.on('line', (line) => log(source, line, output));
};

const buildPackages = async (filters, label) => {
	const started = Date.now();
	log('Packages', `Building ${label}…`);
	const build = spawn('yarn', ['turbo', 'run', 'build', ...filters, '--output-logs=errors-only'], {
		cwd: workspaceRoot,
		stdio: ['inherit', 'pipe', 'pipe'],
		shell: isWindows,
	});
	forwardLines('Packages', build.stderr, process.stderr);
	// Turbo still lists every package on success. Keep its full diagnostics for failed builds.
	const [[code], output] = await Promise.all([once(build, 'close'), text(build.stdout)]);
	if (code !== 0) {
		for (const line of output.trimEnd().split(/\r?\n/)) log('Packages', line, process.stderr);
		return code ?? 1;
	}
	log('Packages', `Built ${label} in ${Date.now() - started} ms`);
	return 0;
};

// Each child leads its own process group so stopping it also stops what it spawned.
// Windows has no process groups; there the tree is stopped with taskkill instead.
const run = (source, args, env, ...extraStdio) => {
	const child = spawn(process.execPath, args, {
		cwd: appRoot,
		stdio: ['inherit', 'pipe', 'pipe', ...extraStdio],
		detached: !isWindows,
		shell: isWindows,
		env: { ...(process.stdout.hasColors?.() && { FORCE_COLOR: '1' }), ...process.env, ...env },
	});
	forwardLines(source, child.stdout, process.stdout);
	forwardLines(source, child.stderr, process.stderr);
	return child;
};

const stopTree = (child) => {
	if (isWindows) {
		spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
		return;
	}
	process.kill(-child.pid, 'SIGTERM');
};

// The client compiles workspace packages from source, so against a remote server only the packages it reads from
// dist are built; the local server needs every package it depends on built.
const buildFilters = remoteServerUrl
	? [...distOnlyWorkspacePackages, ...publicAssetWorkspacePackages].map((name) => `--filter=${name}...`)
	: ['--filter=@rocket.chat/meteor^...'];
console.log(`\n  ${styleText('bold', 'Rocket.Chat')}  ${remoteServerUrl ? 'Client only · remote server' : 'Local development'}\n`);
const buildCode = await buildPackages(buildFilters, remoteServerUrl ? 'client dependencies' : 'workspace dependencies');
if (buildCode !== 0) process.exit(buildCode);

// A client built for production (`yarn build:client`) would make the local server add it to the page next to Vite's.
if (!remoteServerUrl) {
	rmSync(join(appRoot, 'private/vite-manifest.json'), { force: true });
	copyLivechatWidget(appRoot);
}

let server;
let stopping = false;
const children = [];

// A change to a package the server depends on rebuilds it (its dependencies come from turbo's cache); the server bundle
// picks up its new `dist` and restarts the server.
const watchServerPackages = (onRebuilt) => {
	const dryRun = spawnSync('yarn', ['turbo', 'run', 'build', '--filter=@rocket.chat/meteor^...', '--dry=json'], {
		cwd: workspaceRoot,
		encoding: 'utf8',
		shell: isWindows,
		maxBuffer: 64 * 1024 * 1024,
	});
	const serverPackages = new Set(JSON.parse(dryRun.stdout).packages);

	const changed = new Set();
	let timer;
	let building = Promise.resolve();
	const rebuild = () => {
		const names = [...changed];
		changed.clear();
		building = building.then(async () => {
			const filters = names.map((name) => `--filter=${name}`);
			const code = await buildPackages(filters, names.join(', '));
			if (code !== 0) {
				log('Packages', `Building ${names.join(', ')} failed; the server keeps running the previous build.`, process.stderr);
				return;
			}
			onRebuilt();
		});
	};

	const onSourceChange = (name) => (_event, file) => {
		if (!file || /\.(test|spec|stories)\.[jt]sx?$/.test(file)) return;
		changed.add(name);
		clearTimeout(timer);
		timer = setTimeout(rebuild, 300);
	};

	// Only the source directories are watched: on Linux a recursive watch holds one inotify watch per directory, and a
	// package's node_modules alone can use up the system's limit.
	for (const root of ['packages', 'ee/packages']) {
		for (const dir of readdirSync(join(workspaceRoot, root))) {
			const packageDir = join(workspaceRoot, root, dir);
			let name;
			try {
				({ name } = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8')));
			} catch {
				continue;
			}
			if (!serverPackages.has(name)) continue;
			const sourceDirs = ['src', ...readdirSync(packageDir).map((entry) => join(entry, 'src'))]
				.map((sourceDir) => join(packageDir, sourceDir))
				.filter((sourceDir) => existsSync(sourceDir));
			for (const sourceDir of sourceDirs) {
				watch(sourceDir, { recursive: true }, onSourceChange(name)).on('error', (err) =>
					log('Packages', `Stopped watching ${sourceDir}: ${err.message}`, process.stderr),
				);
			}
		}
	}
};

const startServer = async () => {
	const serverBundle = join(appRoot, 'vite/serverBundle.mjs');
	const env = { NODE_ENV: 'development' };
	mkdirSync(join(appRoot, 'dist'), { recursive: true });

	// The server runs from `dist`, where a build has copies of the assets; under `yarn dev` it reads the live ones.
	for (const assets of ['private', '_public']) {
		rmSync(join(appRoot, 'dist', assets), { recursive: true, force: true });
		symlinkSync(join('..', assets), join(appRoot, 'dist', assets), 'junction');
	}

	let mongoUrl = process.env.MONGO_URL;
	if (!mongoUrl) {
		log('MongoDB', `Starting local replica set on port ${Number(serverPort) + 1}…`);
		({ url: mongoUrl } = await startDevMongo({
			appRoot,
			port: Number(serverPort) + 1,
			spawnOptions: { detached: !isWindows },
			onSpawn: (mongod) => children.push(mongod),
		}));
	} else {
		log('MongoDB', 'Using MONGO_URL');
	}

	const serverDist = join(appRoot, 'dist/server');
	const serverEnv = {
		...env,
		MOLECULER_LOG_LEVEL: process.env.MOLECULER_LOG_LEVEL ?? 'warn',
		RC_DEV_LOG_BOX: process.stdout.isTTY ? '1' : '',
		PORT: serverPort,
		MONGO_URL: mongoUrl,
		// Links the server builds (emails, OAuth callbacks, Site_Url) point at the Vite origin.
		ROOT_URL: process.env.ROOT_URL || `http://localhost:${port}`,
	};
	let restartTimer;
	let restarting = false;
	// Restarted here rather than with `node --watch`, whose flag reaches the server's worker threads and stops them.
	const startServerProcess = () => {
		server = run('Server', ['--enable-source-maps', join(serverDist, 'start.js')], serverEnv, 'ipc');
		server.on('message', (message) => {
			if (message?.type === 'logBox') log('Server', message);
		});
		server.on(
			'exit',
			(code, signal) => !signal && !stopping && !restarting && log('Server', `Exited with code ${code}, restarting on the next change.`),
		);
	};
	const restartServer = () => {
		clearTimeout(restartTimer);
		restartTimer = setTimeout(() => {
			if (stopping || restarting) return;
			if (server.exitCode !== null || server.signalCode !== null) return startServerProcess();
			restarting = true;
			server.once('exit', () => {
				restarting = false;
				if (!stopping) startServerProcess();
			});
			stopTree(server);
		}, 300);
	};
	log('Server', 'Bundling…');
	const watcher = run('Server', [serverBundle, '--watch'], env, 'ipc');
	watchServerPackages(() => watcher.send('rebuild'));
	// The bundler cleans `dist/server` on every build, so the server starts only once the first build is written.
	watcher.on('message', ({ type, duration }) => {
		if (type !== 'built') return;
		log('Server', `${server ? 'Rebuilt' : 'Bundled'} in ${duration} ms · ${server ? 'restarting' : 'starting'} on port ${serverPort}…`);
		if (server) restartServer();
		else startServerProcess();
	});
	return watcher;
};

const stopAll = (code = 0) => {
	if (stopping) return;
	stopping = true;
	process.exitCode = code;
	for (const child of [...children, server].filter(Boolean)) {
		try {
			stopTree(child);
		} catch {
			// already gone
		}
	}
	// the file watchers would otherwise keep this process running
	process.exit(code);
};

process.on('SIGINT', () => stopAll());
process.on('SIGTERM', () => stopAll());

if (!remoteServerUrl) children.push(await startServer());
children.push(
	// Tamagui's dev server answers its zero-runtime stylesheet only at an absolute base.
	run('UI', [viteBin, '--config', join(appRoot, 'vite/vite.config.mts'), '--base', '/', '--clearScreen', 'false'], {
		PORT: port,
		RC_SERVER_URL: serverUrl,
		RC_DEV_SERVER_PAGE: remoteServerUrl ? '' : '1',
	}),
);

for (const child of children) {
	child.on('close', (code, signal) => stopAll(code ?? (signal ? 1 : 0)));
}
