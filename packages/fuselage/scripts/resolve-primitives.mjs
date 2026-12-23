import { dirname, join, resolve } from 'node:path';

import MagicString from 'magic-string';

const primitives = join(import.meta.dirname, '../src/primitives');
const RELATIVE_IMPORT = /\b(?:(import|export)(\s+type)?\s*\{([^}]*)\}\s*)?\bfrom\s*(['"])(\.{1,2}\/[^'"\n]*)\4/g;

/** The primitives that are Tamagui's own exports under Fuselage's types, each with the name of that export. */
const TAMAGUI_PRIMITIVES = new Map([
	['View', 'View'],
	['Text', 'Text'],
	['Image', 'View'],
	['styled', 'styled'],
]);

const isPrimitives = (specifier, importer) => {
	const target = resolve(dirname(importer), specifier);
	return target === primitives || ['index', ...TAMAGUI_PRIMITIVES.keys()].some((module) => target === join(primitives, module));
};

const nameOf = (specifier) => specifier.split(/\s/)[0];

const toTamagui = (specifier) => {
	if (specifier.startsWith('type ')) {
		return specifier;
	}
	const name = TAMAGUI_PRIMITIVES.get(nameOf(specifier));
	const local = specifier.split(/\s/).at(-1);
	return name === local ? name : `${name} as ${local}`;
};

/** Takes Tamagui's primitives from `@tamagui/core`, and each of the others from the module of its name. */
const splitImport = (keyword, names, quote, specifier) => {
	const specifiers = names
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean);
	const isTamagui = (name) => name.startsWith('type ') || TAMAGUI_PRIMITIVES.has(nameOf(name));
	const from = (list, source) => `${keyword} { ${list.join(', ')} } from ${quote}${source}${quote}`;
	const directory = specifier.replace(/\/index$/, '');
	const tamagui = specifiers.filter(isTamagui).map(toTamagui);

	return [
		...(tamagui.length ? [from(tamagui, '@tamagui/core')] : []),
		...specifiers.filter((name) => !isTamagui(name)).map((name) => from([name], `${directory}/${nameOf(name)}`)),
	].join('; ');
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
			if (!/\.tsx?$/.test(file) || !(code.includes('primitives') || file.startsWith(primitives))) {
				return null;
			}

			const output = new MagicString(code);
			for (const match of code.matchAll(RELATIVE_IMPORT)) {
				const [statement, keyword, type, names, quote, specifier] = match;
				if (type || !isPrimitives(specifier, file)) {
					continue;
				}
				if (!keyword) {
					throw new Error(`${file}: import the primitives by name`);
				}
				output.overwrite(match.index, match.index + statement.length, splitImport(keyword, names, quote, specifier));
			}

			return output.hasChanged() ? { code: output.toString(), map: output.generateMap({ hires: true }) } : null;
		},
	},
});
