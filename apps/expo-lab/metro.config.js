const path = require('path');

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

const inWorktree = __dirname.includes('.claude/worktrees/');
const existingBlockList = config.resolver.blockList;
let blockListEntries = [];
if (existingBlockList) {
	blockListEntries = Array.isArray(existingBlockList) ? existingBlockList : [existingBlockList];
}
config.resolver.blockList = [...blockListEntries, /\.git\/.*/, ...(inWorktree ? [] : [/\.claude\/worktrees\/.*/])];

config.resolver.unstable_enablePackageExports = true;

// Expo pins an exact React and the lab installs its own Tamagui; the monorepo hoists other copies to the root. Force a single copy of each.
const singletons = ['react', 'react-dom', 'react-native', 'scheduler', '@tamagui/core', '@tamagui/web'];
const upstream = config.resolver.resolveRequest;
const fuselageSrc = path.resolve(__dirname, '../../packages/fuselage/src');
const gazzodownSrc = path.resolve(__dirname, '../../packages/gazzodown/src');
const fuselageUiKitSrc = path.resolve(__dirname, '../../packages/fuselage-ui-kit/src');
const emptyModule = path.join(__dirname, 'stubs/empty.js');
const randomClient = path.resolve(__dirname, '../../packages/random/dist/main.client.js');
config.watchFolders = [
	...(config.watchFolders ?? []),
	path.resolve(__dirname, '../../packages/fuselage'),
	path.resolve(__dirname, '../../packages/gazzodown'),
	path.resolve(__dirname, '../../packages/fuselage-ui-kit'),
];

// Fuselage .native.tsx files may import native-only deps (expo-video, expo-audio) that live here, not in fuselage's own node_modules
config.resolver.nodeModulesPaths = [...(config.resolver.nodeModulesPaths ?? []), path.resolve(__dirname, 'node_modules')];

// TypeScript sources of ES module packages import each other by their compiled `.js` names.
const resolveCompiledName = (resolve) => (context, moduleName, platform) => {
	try {
		return resolve(context, moduleName, platform);
	} catch (error) {
		if (!/^\.{1,2}\/.*\.js$/.test(moduleName) || !/\.tsx?$/.test(context.originModulePath)) throw error;
		return resolve(context, moduleName.replace(/\.js$/, ''), platform);
	}
};

config.resolver.resolveRequest = (context, moduleName, platform) => {
	const resolve = resolveCompiledName(upstream ?? context.resolveRequest);
	const native = platform !== 'web';
	if (native && /\.s?css$/.test(moduleName)) return { type: 'sourceFile', filePath: emptyModule };
	if (native && moduleName === '@rocket.chat/fuselage') return { type: 'sourceFile', filePath: path.join(fuselageSrc, 'index.runtime.ts') };
	if (native && moduleName === '@rocket.chat/gazzodown')
		return { type: 'sourceFile', filePath: path.join(gazzodownSrc, 'index.native.ts') };
	if (native && moduleName === '@rocket.chat/fuselage-ui-kit')
		return { type: 'sourceFile', filePath: path.join(fuselageUiKitSrc, 'index.native.ts') };
	if (native && moduleName === '@rocket.chat/random') return { type: 'sourceFile', filePath: randomClient };
	if (native && moduleName === 'react-dom/server' && /\/packages\/gazzodown-alt\//.test(context.originModulePath)) {
		return { type: 'sourceFile', filePath: emptyModule };
	}
	if (!singletons.some((s) => moduleName === s || moduleName.startsWith(`${s}/`))) {
		return resolve(context, moduleName, platform);
	}
	return resolve({ ...context, originModulePath: path.join(__dirname, 'index.ts') }, moduleName, platform);
};

module.exports = config;
