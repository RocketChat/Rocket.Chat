import { dirname, join, resolve } from 'node:path';

import MagicString from 'magic-string';

import { drawIcons } from './draw-icons.mjs';

const primitives = join(import.meta.dirname, '../src/primitives');
const RELATIVE_IMPORT = /\b(?:(import|export)(\s+type)?\s*\{([^}]*)\}\s*)?\bfrom\s*(['"])(\.{1,2}\/[^'"\n]*)\4/g;

/** The primitives that are Tamagui's own exports under Fuselage's types. */
const TAMAGUI_PRIMITIVES = ['View', 'Text', 'styled'];

/** What `src/primitives/bases.ts` exports: the frameable primitives, and `styled`. */
const BASES = [...TAMAGUI_PRIMITIVES, 'Icon', 'Image', 'TextField'];

const isPrimitives = (specifier, importer, modules = TAMAGUI_PRIMITIVES) => {
	const target = resolve(dirname(importer), specifier);
	return target === primitives || ['index', ...modules].some((module) => target === join(primitives, module));
};

/** Takes Tamagui's primitives from `@tamagui/core`, and each of the others from the module of its name. */
const splitImport = (keyword, names, quote, specifier) => {
	const specifiers = names
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean);
	const isTamagui = (name) => name.startsWith('type ') || TAMAGUI_PRIMITIVES.includes(name.split(/\s/)[0]);
	const from = (list, source) => `${keyword} { ${list.join(', ')} } from ${quote}${source}${quote}`;
	const directory = specifier.replace(/\/index$/, '');
	const tamagui = specifiers.filter(isTamagui);

	return [
		...(tamagui.length ? [from(tamagui, '@tamagui/core')] : []),
		...specifiers.filter((name) => !isTamagui(name)).map((name) => from([name], `${directory}/${name.split(/\s/)[0]}`)),
	].join('; ');
};

/**
 * Lets Tamagui's zero-runtime compiler lower frames made of Fuselage's primitives. It goes before `tamaguiPlugin`, in
 * every build that enables `zeroRuntime`.
 *
 * The compiler erases a frame only when the source it is given imports `@tamagui/core` by name, and it reads the modules
 * that source imports from disk, past every transform: hence both hooks. `tamaguiPlugin` takes `src/primitives/bases.ts`,
 * where `resolveId` leads, in its `components`.
 *
 * @returns {import('vite').Plugin}
 */
export const resolvePrimitives = () => ({
	name: 'fuselage-resolve-primitives',
	enforce: 'pre',
	resolveId(specifier, importer) {
		if (!importer || !specifier.startsWith('.') || !isPrimitives(specifier, importer.split('?')[0], BASES)) {
			return null;
		}

		return join(primitives, 'bases.ts');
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
			drawIcons(file, code, output);

			return output.hasChanged() ? { code: output.toString(), map: output.generateMap({ hires: true }) } : null;
		},
	},
});
