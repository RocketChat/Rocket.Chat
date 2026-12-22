import { dirname, join, resolve } from 'node:path';

import MagicString from 'magic-string';

const primitives = join(import.meta.dirname, '../src/primitives');
const PRIMITIVES_IMPORT = /(\bfrom\s*)(['"])(\.{1,2}\/[^'"\n]*)\2/g;

const isPrimitives = (specifier, importer) => {
	const target = resolve(dirname(importer), specifier);
	return target === primitives || target === join(primitives, 'index');
};

/**
 * Lets Tamagui's zero-runtime compiler lower frames made of Fuselage's primitives. It goes before `tamaguiPlugin`, in
 * every build that enables `zeroRuntime`.
 *
 * The compiler erases a frame only when the source it is given imports `@tamagui/core` by name, and it reads the modules
 * that source imports from disk, past every transform: hence both hooks.
 *
 * @returns {import('vite').Plugin}
 */
export const resolvePrimitives = () => ({
	name: 'fuselage-resolve-primitives',
	enforce: 'pre',
	resolveId(specifier, importer, options) {
		if (!importer || !specifier.startsWith('.') || !isPrimitives(specifier, importer.split('?')[0])) {
			return null;
		}

		return this.resolve('@tamagui/core', join(primitives, 'index.ts'), { ...options, skipSelf: true });
	},
	transform: {
		// `tamagui-compiler` is itself `order: 'pre'`: a transform in the default order would come after it
		order: 'pre',
		handler(code, id) {
			const file = id.split('?')[0];
			if (!/\.tsx?$/.test(file) || !code.includes('primitives')) {
				return null;
			}

			const output = new MagicString(code);
			for (const match of code.matchAll(PRIMITIVES_IMPORT)) {
				const [statement, from, quote, specifier] = match;
				if (isPrimitives(specifier, file)) {
					output.overwrite(match.index, match.index + statement.length, `${from}${quote}@tamagui/core${quote}`);
				}
			}

			return output.hasChanged() ? { code: output.toString(), map: output.generateMap({ hires: true }) } : null;
		},
	},
});
