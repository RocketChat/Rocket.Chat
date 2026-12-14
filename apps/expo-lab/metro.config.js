const path = require('path');

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.unstable_enablePackageExports = true;

// Expo pins an exact React and the lab installs its own Tamagui; the monorepo hoists other copies to the root. Force a single copy of each.
const singletons = ['react', 'react-dom', 'react-native', 'scheduler', '@tamagui/core', '@tamagui/web'];
const upstream = config.resolver.resolveRequest;
const fuselageSrc = path.resolve(__dirname, '../../packages/fuselage/src');
const emptyModule = path.join(__dirname, 'stubs/empty.js');
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../../packages/fuselage')];

config.resolver.resolveRequest = (context, moduleName, platform) => {
	const resolve = upstream ?? context.resolveRequest;
	const native = platform !== 'web';
	if (native && /\.s?css$/.test(moduleName)) return { type: 'sourceFile', filePath: emptyModule };
	if (native && moduleName === '@rocket.chat/fuselage') return { type: 'sourceFile', filePath: path.join(fuselageSrc, 'index.runtime.ts') };
	if (!singletons.some((s) => moduleName === s || moduleName.startsWith(`${s}/`))) {
		return resolve(context, moduleName, platform);
	}
	return resolve({ ...context, originModulePath: path.join(__dirname, 'index.ts') }, moduleName, platform);
};

module.exports = config;
