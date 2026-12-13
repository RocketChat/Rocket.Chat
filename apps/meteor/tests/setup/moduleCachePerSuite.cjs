// Gives each suite that mocks modules its own copy of the app modules, and gives the other suites theirs back once it restores its mocks.
const { createRequire, registerHooks } = require('node:module');
const path = require('node:path');
const { mock } = require('node:test');
const { fileURLToPath } = require('node:url');

const { register: metricsRegistry } = require('prom-client');

const appRoot = path.resolve(__dirname, '../..') + path.sep;
const testsRoot = path.join(appRoot, 'tests') + path.sep;
const nodeModules = `${path.sep}node_modules${path.sep}`;
const isAppModule = (id) => id.startsWith(appRoot) && !id.startsWith(testsRoot) && !id.includes(nodeModules);
const isTestFile = (id) => /\.test\.[jt]s$/.test(id);

let suite = 0;
let cacheBeforeMocks;

registerHooks({
	resolve(specifier, context, nextResolve) {
		const result = nextResolve(specifier, context);
		if (
			!cacheBeforeMocks ||
			!context.conditions.includes('import') ||
			!isTestFile(context.parentURL ?? '') ||
			!result.url.startsWith('file:')
		) {
			return result;
		}
		delete require.cache[fileURLToPath(result.url)];
		return { ...result, url: `${result.url}?suite=${suite}` };
	},
});

const callerFile = () => {
	const frame = new Error().stack.split('\n').find((line, index) => index > 1 && !line.includes(__filename));
	const location = frame.match(/\((.*):\d+:\d+\)$/)?.[1] ?? frame.match(/at (.*):\d+:\d+$/)[1];
	return location.startsWith('file://') ? fileURLToPath(location) : location;
};

const importedBy = (id, seen = new Set()) => {
	if (seen.has(id)) {
		return seen;
	}
	seen.add(id);
	for (const child of require.cache[id]?.children ?? []) {
		importedBy(child.id, seen);
	}
	return seen;
};

const startSuite = (testFile) => {
	cacheBeforeMocks = { ...require.cache };
	suite++;
	metricsRegistry.clear();
	const keep = importedBy(testFile);
	for (const id of Object.keys(require.cache)) {
		if (isAppModule(id) && !keep.has(id)) {
			delete require.cache[id];
		}
	}
};

const mockModule = mock.module?.bind(mock);
const restoreAll = mock.restoreAll.bind(mock);

mock.module = (specifier, options) => {
	const caller = callerFile();
	if (!cacheBeforeMocks) {
		startSuite(caller);
	}
	const resolved = specifier.startsWith('node:') || path.isAbsolute(specifier) ? specifier : createRequire(caller).resolve(specifier);
	return mockModule(resolved, options);
};

mock.restoreAll = () => {
	restoreAll();
	if (!cacheBeforeMocks) {
		return;
	}
	for (const id of Object.keys(require.cache)) {
		if (!(id in cacheBeforeMocks)) {
			delete require.cache[id];
		}
	}
	Object.assign(require.cache, cacheBeforeMocks);
	cacheBeforeMocks = undefined;
};
