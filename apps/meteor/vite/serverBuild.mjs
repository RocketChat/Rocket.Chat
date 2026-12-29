// Builds the server into `dist/server`: each module reachable from `server/main.ts` is transpiled on its own, so Node
// runs them with their own module semantics (top-level await across import cycles). `--watch` rebuilds on changes.
import { exec } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync, watch } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire, isBuiltin } from 'node:module';
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

import { createInstrumenter } from 'istanbul-lib-instrument';
import { transform } from 'rolldown/utils';

import { isCommonJsUrl, rewriteForNode } from './nodeInterop.mjs';
import { sourcePackageRoots } from './sourcePackages.mjs';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const workspaceRoot = realpathSync(join(appRoot, '../..'));
const require = createRequire(import.meta.url);
const execAsync = promisify(exec);
const development = process.env.NODE_ENV === 'development';
const coverage = process.env.BABEL_ENV === 'coverage';
const instrumenter = coverage && createInstrumenter({ esModules: true, compact: false, produceSourceMap: false });
const distDir = join(appRoot, 'dist/server');
const tsconfig = join(appRoot, 'tsconfig.json');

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

// The workspace packages built by tsc alone are built from their sources with the app, as ESM, so the server runs the same
// modules whatever built the packages' `dist`.
const sourceRoots = sourcePackageRoots(workspaceRoot);
const sourceRootOf = (path) => sourceRoots.find((root) => path.startsWith(root));

const existingFile = (candidates) => candidates.find((candidate) => existsSync(candidate) && statSync(candidate).isFile());

const resolveFrom = (source, specifier) => {
	try {
		const url = import.meta.resolve(specifier, pathToFileURL(source).href);
		const path = url.startsWith('file:') && existingFile([fileURLToPath(url)]);
		return path ? realpathSync(path) : undefined;
	} catch {
		return undefined;
	}
};

// The source a module of a package's `dist` was built from.
const packageSourceOf = (path) => {
	const root = sourceRootOf(path);
	if (!root || !path.startsWith(join(root, 'dist/'))) return undefined;
	const built = path.slice(join(root, 'dist/').length).replace(/\.js$/, '');
	const base = built.startsWith('src/') ? join(root, built) : join(root, 'src', built);
	return existingFile([`${base}.ts`, `${base}.tsx`]);
};

// Packages are loaded by Node, which resolves a relative import or a package subpath only with its file name in full;
// the workspace packages' ESM builds and some imports of the app leave out `.js` or `/index.js`.
const startModule = `import { registerHooks } from 'node:module';
import { join } from 'node:path';

registerHooks({
	resolve(specifier, context, nextResolve) {
		try {
			return nextResolve(specifier, context);
		} catch (err) {
			if (err.code !== 'ERR_MODULE_NOT_FOUND' && err.code !== 'ERR_UNSUPPORTED_DIR_IMPORT') throw err;
			for (const suffix of ['.js', '/index.js']) {
				try {
					return nextResolve(specifier + suffix, context);
				} catch {}
			}
			throw err;
		}
	},
});

// A built server is a production one unless told otherwise, as Meteor's bundle was.
process.env.NODE_ENV ??= 'production';

// The server reads private/ and _public/ from the directory it runs in, as Meteor ran its bundle from programs/server.
process.chdir(join(import.meta.dirname, '..'));

await import('./server/main.js');
`;

// The e2e tests of a coverage build read the counters of the app's modules from the report it writes when it stops.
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

const sourceExtensions = ['.ts', '.tsx', '.js', '.mjs', '.cjs'];

const resolveSource = (from, specifier) => {
	const base = resolve(dirname(from), specifier);
	return existingFile([
		base,
		...sourceExtensions.map((ext) => base + ext),
		...sourceExtensions.map((ext) => join(base, `index${ext}`)),
		// TypeScript lets an import name the `.js` its `.ts` builds to
		base.replace(/\.js$/, '.ts'),
		base.replace(/\.js$/, '.tsx'),
	]);
};

const isAppSource = (source) => {
	const path = relative(appRoot, source);
	return !path.startsWith('..') && !isAbsolute(path);
};

const outputPath = (source) =>
	(isAppSource(source) ? join(distDir, relative(appRoot, source)) : join(distDir, 'workspace', relative(workspaceRoot, source))).replace(
		/\.(ts|tsx|mjs|cjs)$/,
		'.js',
	);

const specifierPattern = /((?:from|import)\s*\(?\s*)"([^"]+)"/g;

const relativeSpecifiers = (code) =>
	[...code.matchAll(specifierPattern)].map(([, , specifier]) => specifier).filter((specifier) => specifier.startsWith('.'));

const resolvePackage = (source, specifier) => resolveFrom(source, specifier) ?? resolveFrom(source, `${specifier}.js`);

// The module a workspace package built from source runs for `path`, a file of the package.
const packageModule = (path) => packageSourceOf(path) ?? (sourceRootOf(path) && !path.includes('/node_modules/') ? path : undefined);

// Points the imports of the workspace packages built from source at their built modules, and the imports of such a
// package's own dependencies at where they are installed, which the built module's directory does not reach.
const rewritePackageImports = (source, target, code) => {
	const packageSources = [];
	const rewritten = code.replace(specifierPattern, (statement, prefix, specifier) => {
		if (specifier.startsWith('node:') || isBuiltin(specifier)) return statement;
		let file;
		if (specifier.startsWith('.')) {
			const resolved = resolveSource(source, specifier);
			const module = resolved && packageSourceOf(resolved);
			if (!module) return statement;
			packageSources.push(module);
			file = outputPath(module);
		} else {
			const resolved = resolvePackage(source, specifier);
			if (!resolved) return statement;
			const module = packageModule(resolved);
			const importerRoot = sourceRootOf(source);
			if (module) {
				packageSources.push(module);
				file = outputPath(module);
			} else if (importerRoot && resolved.startsWith(join(importerRoot, 'node_modules/'))) {
				file = resolved;
			} else {
				return statement;
			}
		}
		const path = relative(dirname(target), file);
		return `${prefix}"${path.startsWith('.') ? path : `./${path}`}"`;
	});
	return { code: rewritten, packageSources };
};

const writeIfChanged = async (path, content) => {
	if (existsSync(path) && (await readFile(path, 'utf8')) === content) return false;
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, content);
	return true;
};

const buildModule = async (source) => {
	const target = outputPath(source);
	if (source.endsWith('rocketchat.info')) return { written: await writeIfChanged(`${target}.js`, await infoModule()), imports: [] };
	if (source.endsWith('rocketchat-supported-versions.info')) {
		return { written: await writeIfChanged(`${target}.js`, await supportedVersionsModule()), imports: [] };
	}
	if (extname(source) === '.json') return { written: await writeIfChanged(target, await readFile(source, 'utf8')), imports: [] };

	const root = sourceRootOf(source);
	const result = await transform(source, await readFile(source, 'utf8'), {
		cwd: root ?? appRoot,
		tsconfig: root ? join(root, 'tsconfig.json') : tsconfig,
		target: 'esnext',
		sourcemap: true,
	});
	if (result.errors.length) throw new AggregateError(result.errors, `Could not transpile ${relative(workspaceRoot, source)}`);
	const isCommonJs = (specifier) => {
		const resolved = resolveFrom(source, specifier);
		return Boolean(resolved) && !sourceRootOf(resolved) && isCommonJsUrl(pathToFileURL(resolved).href);
	};
	const transpiled = coverage && !root ? instrumenter.instrumentSync(result.code, source, result.map) : result.code;
	const { code, packageSources } = rewritePackageImports(source, target, rewriteForNode(transpiled, isCommonJs));
	const map = { ...result.map, sources: [relative(dirname(target), source)] };
	const written = await writeIfChanged(target, `${code}\n//# sourceMappingURL=${relative(dirname(target), target)}.map\n`);
	if (written) await writeFile(`${target}.map`, JSON.stringify(map));
	return {
		written,
		imports: relativeSpecifiers(result.code)
			.map((specifier) => resolveSource(source, specifier) ?? specifier)
			.filter((dependency) => !packageSourceOf(dependency)),
		packageSources,
	};
};

const buildServer = async () => {
	const seen = new Set();
	let written = 0;
	const visit = async (source) => {
		if (seen.has(source)) return;
		seen.add(source);
		const result = await buildModule(source);
		written += Number(result.written);
		await Promise.all([
			...result.imports.map((dependency) => {
				if (dependency.endsWith('.info')) return visit(resolve(dirname(source), dependency));
				if (dependency.startsWith('.')) throw new Error(`${relative(workspaceRoot, source)} imports ${dependency}, which does not exist`);
				return visit(dependency);
			}),
			...(result.packageSources ?? []).map(visit),
		]);
	};
	await visit(join(appRoot, 'server/main.ts'));
	await writeIfChanged(join(distDir, 'package.json'), '{ "type": "module" }\n');
	await writeIfChanged(join(distDir, 'start.js'), coverage ? `import './coverage.js';\n${startModule}` : startModule);
	if (coverage) await writeIfChanged(join(distDir, 'coverage.js'), coverageReport);
	return { modules: seen.size, written };
};

if (process.argv.includes('--watch')) {
	let timer;
	let running = Promise.resolve();
	const rebuild = (_event, file) => {
		if (
			!file ||
			/(^|\/)(node_modules|dist|\.local|tests|client|_public|private)(\/|$)/.test(file) ||
			!/\.(tsx?|m?js|info|json)$/.test(file)
		)
			return;
		clearTimeout(timer);
		timer = setTimeout(() => {
			running = running.then(async () => {
				const started = Date.now();
				try {
					const { written } = await buildServer();
					if (!written) return;
					console.log(`server rebuilt in ${Date.now() - started} ms (${written} files)`);
					process.send?.('built');
				} catch (err) {
					console.error(err);
				}
			});
		}, 100);
	};
	watch(appRoot, { recursive: true }, rebuild);
	sourceRoots.forEach((root) => watch(join(root, 'src'), { recursive: true }, rebuild));
} else {
	await rm(distDir, { recursive: true, force: true });
	const started = Date.now();
	const { modules } = await buildServer();
	console.log(`server built in ${Date.now() - started} ms (${modules} modules)`);
}
