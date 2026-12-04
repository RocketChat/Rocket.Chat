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

// Expo pins an exact React; the monorepo hoists a different one to the root. Force a single copy.
const singletons = ['react', 'react-dom', 'react-native', 'scheduler'];
const upstream = config.resolver.resolveRequest;
const fuselageSrc = path.resolve(__dirname, '../../packages/fuselage/src');
const gazzodownSrc = path.resolve(__dirname, '../../packages/gazzodown/src');
const fuselageUiKitSrc = path.resolve(__dirname, '../../packages/fuselage-ui-kit/src');
const uiComposerSrc = path.resolve(__dirname, '../../packages/ui-composer/src');
const emptyModule = path.join(__dirname, 'stubs/empty.js');
const randomClient = path.resolve(__dirname, '../../packages/random/dist/main.client.js');
config.watchFolders = [
	...(config.watchFolders ?? []),
	path.resolve(__dirname, '../../packages/fuselage'),
	path.resolve(__dirname, '../../packages/gazzodown'),
	path.resolve(__dirname, '../../packages/fuselage-ui-kit'),
	path.resolve(__dirname, '../../packages/ui-composer'),
];

// Fuselage .native.tsx files may import native-only deps (expo-video, expo-audio) that live here, not in fuselage's own node_modules
config.resolver.nodeModulesPaths = [...(config.resolver.nodeModulesPaths ?? []), path.resolve(__dirname, 'node_modules')];

config.resolver.resolveRequest = (context, moduleName, platform) => {
	const resolve = upstream ?? context.resolveRequest;
	const native = platform !== 'web';
	if (native && /\.s?css$/.test(moduleName)) return { type: 'sourceFile', filePath: emptyModule };
	if (native && moduleName === '@rocket.chat/fuselage') return { type: 'sourceFile', filePath: path.join(fuselageSrc, 'index.runtime.ts') };
	if (native && moduleName === '@rocket.chat/gazzodown')
		return { type: 'sourceFile', filePath: path.join(gazzodownSrc, 'index.native.ts') };
	if (native && moduleName === '@rocket.chat/fuselage-ui-kit')
		return { type: 'sourceFile', filePath: path.join(fuselageUiKitSrc, 'index.native.ts') };
	if (native && moduleName === '@rocket.chat/ui-composer') return { type: 'sourceFile', filePath: path.join(uiComposerSrc, 'index.ts') };
	if (native && moduleName.endsWith('.js') && context.originModulePath.includes('/ui-composer/src/')) {
		return resolve(context, moduleName.replace(/\.js$/, ''), platform);
	}
	// The package maps `browser` to the client build; Metro's native conditions pick the Node one (`node:crypto`)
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
