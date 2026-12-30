// Bundles the server into `dist/server` with rolldown. `--watch` rebuilds on changes.
import { exec } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createRequire, isBuiltin } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { createInstrumenter } from 'istanbul-lib-instrument';
import { build, watch } from 'rolldown';
import { transform } from 'rolldown/utils';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const execAsync = promisify(exec);
const development = process.env.NODE_ENV === 'development';
const coverage = process.env.BABEL_ENV === 'coverage';
const distDir = join(appRoot, 'dist/server');

const readJson = (file) => JSON.parse(readFileSync(join(appRoot, file), 'utf8'));

const git = async (command) => {
	try {
		return (await execAsync(`git ${command}`, { cwd: appRoot })).stdout.trim();
	} catch (err) {
		if (!development) throw err;
		return undefined;
	}
};

const infoModule = async () => {
	const info = {
		...readJson('rocketchat.info'),
		build: { date: new Date().toISOString(), nodeVersion: process.version, arch: process.arch, platform: process.platform },
		marketplaceApiVersion: require('@rocket.chat/apps-engine/package.json').version.replace(/^[^0-9]/g, ''),
	};
	const log = await git("log --pretty=format:'%H%n%ad%n%an%n%s' -n 1");
	if (log) {
		const [hash, date, author, ...subject] = log.split('\n');
		info.commit = { hash, date, author, subject: subject.join('\n'), branch: await git('rev-parse --abbrev-ref HEAD') };
		info.commit.tag = await git('describe --abbrev=0 --tags').catch(() => undefined);
	}
	const minimumClientVersions = readJson('package.json').rocketchat?.minimumClientVersions ?? {};
	return `export const Info = ${JSON.stringify(info)};\nexport const minimumClientVersions = ${JSON.stringify(minimumClientVersions)};`;
};

const supportedVersionsModule = async () => {
	if (development) {
		return 'export const supportedVersions = {};';
	}
	const { version } = readJson('package.json');
	let type = 'stable';
	if (version.includes('-rc.')) type = 'candidate';
	else if (version.includes('-develop')) type = 'develop';
	const url = `https://releases.rocket.chat/v2/server/supportedVersions?includeDraftType=${type}&includeDraftTag=${version}`;
	const supportedVersions = await (await fetch(url)).json();
	if (!supportedVersions?.signed) {
		throw new Error(`Invalid supportedVersions result from ${url}`);
	}
	if (Math.abs(Date.now() - new Date(supportedVersions.timestamp).getTime()) > 60 * 60 * 1000) {
		throw new Error(`Invalid supportedVersions timestamp from ${url}`);
	}
	if (supportedVersions.versions.some(({ expiration }) => new Date(expiration) < new Date('2019-04-01T00:00:00.000Z'))) {
		throw new Error(`Invalid supportedVersions expiration from ${url}`);
	}
	return `export const supportedVersions = ${JSON.stringify(supportedVersions)};`;
};

// Packages the server finds on disk at runtime: native addons, files read or spawned by path, and modules loaded by name;
// and CommonJS packages that only work in sloppy mode, which the bundle's ES modules would run in strict mode.
const external = [
	/^@napi-rs\//,
	'@kaciras/deasync',
	'@rocket.chat/message-parser-napi',
	'bcrypt',
	'isolated-vm',
	'sharp',
	'@grpc/grpc-js',
	'@rocket.chat/apps',
	'@rocket.chat/pdf-worker',
	'jsdom',
	'ldapjs',
	'moleculer',
	'pino',
	'swagger-ui-express',
];

// Packages the server loads by a name or path built at runtime, which the bundle never sees imported.
const runtimePackages = [
	'@mediapipe/tasks-vision',
	'@rocket.chat/background-effects-assets',
	'@rocket.chat/i18n',
	'@sapphi-red/web-noise-suppressor',
];

const isExternal = (id) =>
	external.some((entry) => (typeof entry === 'string' ? id === entry || id.startsWith(`${entry}/`) : entry.test(id)));

const packageName = (id) =>
	id
		.split('/')
		.slice(0, id.startsWith('@') ? 2 : 1)
		.join('/');

// Node's ES module resolver needs the file extension that some deep imports of external packages leave out.
const externalSubpaths = {
	name: 'external-subpaths',
	resolveId(source) {
		if (!isExternal(source)) return null;
		const extensionless = source.split('/').length > packageName(source).split('/').length && !/\.([cm]?js|json)$/.test(source);
		return { id: extensionless ? `${source}.js` : source, external: true };
	},
};

// The packages a built server loads from node_modules, for the production install to keep. CommonJS code bundled from
// dependencies requires some packages only when they are installed, such as the MongoDB driver's compression and
// encryption add-ons: those are optional.
let externals;
const externalsManifest = {
	name: 'externals-manifest',
	generateBundle(_, bundle) {
		const required = new Set(runtimePackages);
		// prometheus-gc-stats loads it through `optional(name)`, which the scan below does not see.
		const optional = new Set(['@sematext/gc-stats']);
		for (const chunk of Object.values(bundle)) {
			if (chunk.type !== 'chunk') continue;
			for (const id of [...chunk.imports, ...chunk.dynamicImports]) {
				if (!(id in bundle) && !isBuiltin(id)) required.add(packageName(id));
			}
			for (const [, id] of chunk.code.matchAll(/__require\("([^"]+)"\)/g)) {
				if (!isBuiltin(id)) (isExternal(id) ? required : optional).add(packageName(id));
			}
		}
		externals = { required: [...required].sort(), optional: [...optional].filter((name) => !required.has(name)).sort() };
	},
};

const generatedModules = {
	name: 'rocketchat-generated-modules',
	load: {
		filter: { id: /\.info$/ },
		async handler(id) {
			if (id.endsWith('rocketchat.info')) return infoModule();
			if (id.endsWith('rocketchat-supported-versions.info')) return supportedVersionsModule();
		},
	},
};

// apps/meteor is `"type": "commonjs"`, which makes a module with imports but no exports CommonJS to the bundler; the server runs
// its sources as ES modules, whose top-level await the bundler only keeps for ES modules.
const sourcesAsEsm = {
	name: 'sources-as-esm',
	transform: {
		filter: { id: { include: /\.tsx?$/, exclude: /node_modules/ } },
		// Appending moves no code, so the source map stays as it is.
		handler: (code) => ({ code: `${code}\nexport {};\n`, map: null }),
	},
};

// Stack traces map back to the app's own sources only, as under Meteor: maps of every bundled package cost memory and
// time under --enable-source-maps.
const unmappedPackages = {
	name: 'unmapped-packages',
	transform: {
		filter: { id: /[\\/]node_modules[\\/]/ },
		handler: (code) => ({ code, map: { version: 3, sources: [], names: [], mappings: '' } }),
	},
};

const instrumenter = coverage && createInstrumenter({ esModules: true, compact: false, produceSourceMap: true });

const coverageInstrumentation = {
	name: 'coverage-instrumentation',
	transform: {
		filter: { id: { include: /\.[cm]?[jt]sx?$/, exclude: /node_modules/ } },
		async handler(code, id) {
			if (relative(appRoot, id).startsWith('..')) return null;
			// istanbul reads JavaScript, and plugins see the TypeScript source
			const js = await transform(id, code, { cwd: appRoot, tsconfig: join(appRoot, 'tsconfig.json'), target: 'esnext', sourcemap: true });
			return { code: instrumenter.instrumentSync(js.code, id, js.map), map: instrumenter.lastSourceMap() };
		},
	},
};

const startModule = `import { constants } from 'node:os';
import { join } from 'node:path';

// A built server is a production one unless told otherwise, as Meteor's bundle was.
process.env.NODE_ENV ??= 'production';

// The server reads private/ and _public/ from the directory it runs in, as Meteor ran its bundle from programs/server.
process.chdir(join(import.meta.dirname, '..'));

// Node ignores SIGINT and SIGTERM in a container's PID 1 unless they are handled, and exiting also runs the exit handlers.
for (const signal of ['SIGINT', 'SIGTERM']) {
	process.once(signal, () => {
		const exit = () => process.exit(128 + constants.signals[signal]);
		if (process.listenerCount(signal) === 0) return exit();
		// Moleculer leaves the network and then exits; the limit stays under the 10 seconds Docker waits before killing.
		setTimeout(exit, 8000);
	});
}

await import('./main.js');
`;

const coverageReport = `import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { COVERAGE_DIR, COVERAGE_FILE_NAME, COVERAGE_REPORTER } = process.env;
if (COVERAGE_DIR && COVERAGE_FILE_NAME && COVERAGE_REPORTER === 'json') {
	process.on('exit', () => {
		mkdirSync(COVERAGE_DIR, { recursive: true });
		writeFileSync(join(COVERAGE_DIR, COVERAGE_FILE_NAME), JSON.stringify(globalThis.__coverage__ ?? {}));
	});
}
`;

const options = {
	input: { main: join(appRoot, 'server/main.ts') },
	cwd: appRoot,
	platform: 'node',
	tsconfig: join(appRoot, 'tsconfig.json'),
	plugins: [
		externalSubpaths,
		externalsManifest,
		generatedModules,
		sourcesAsEsm,
		unmappedPackages,
		coverage && coverageInstrumentation,
	].filter(Boolean),
	transform: { target: 'esnext' },
	output: {
		dir: distDir,
		format: 'esm',
		sourcemap: true,
		sourcemapExcludeSources: true,
		cleanDir: true,
		entryFileNames: '[name].js',
		chunkFileNames: 'chunks/[name]-[hash].js',
		codeSplitting: {
			groups: [
				{ name: 'connection', test: /server[\\/](database[\\/]connection|tracing)\.ts$/, priority: 100 },
				{ name: 'models', test: /server[\\/]models\.ts$/, priority: 99 },
			],
		},
	},
};

const writeEntryFiles = async () => {
	await writeFile(join(distDir, 'package.json'), '{ "type": "module" }\n');
	await writeFile(join(distDir, 'externals.json'), `${JSON.stringify(externals, null, '\t')}\n`);
	await writeFile(join(distDir, 'start.js'), coverage ? `import './coverage.js';\n${startModule}` : startModule);
	if (coverage) await writeFile(join(distDir, 'coverage.js'), coverageReport);
};

if (process.argv.includes('--watch')) {
	const evalDependencies = new Set();
	let previousEvalSummary;

	// A workspace package's build empties its `dist` before writing it again, so the watcher leaves package builds out and the
	// dev runner asks for a fresh bundle once one has finished.
	const startWatcher = () => {
		const watcher = watch({
			...options,
			onwarn(warning, warn) {
				const id = warning.id?.replaceAll('\\', '/');
				if (warning.code === 'EVAL' && id?.includes('/node_modules/')) {
					evalDependencies.add(packageName(id.split('/node_modules/').at(-1)));
					return;
				}
				warn(warning);
			},
			watch: {
				buildDelay: 100,
				exclude: [/node_modules/, /apps[\\/]meteor[\\/](dist|\.local|tests|client)[\\/]/, /packages[\\/][^\\/]+[\\/]dist[\\/]/],
			},
		});
		watcher.on('event', async (event) => {
			if (event.code === 'ERROR') console.error(event.error);
			if (event.code === 'BUNDLE_END') {
				const summary = [...evalDependencies].sort().join(', ');
				if (summary && summary !== previousEvalSummary) console.warn(`Direct eval in dependencies: ${summary}`);
				previousEvalSummary = summary;
				evalDependencies.clear();
				await event.result.close();
				await writeEntryFiles();
				if (process.send) process.send({ type: 'built', duration: event.duration });
				else console.log(`server rebuilt in ${event.duration} ms`);
			}
		});
		return watcher;
	};
	let watcher = startWatcher();
	process.on('message', async (message) => {
		if (message !== 'rebuild') return;
		await watcher.close();
		watcher = startWatcher();
	});
} else {
	const started = Date.now();
	await build(options);
	await writeEntryFiles();
	console.log(`server bundled in ${Date.now() - started} ms`);
}
