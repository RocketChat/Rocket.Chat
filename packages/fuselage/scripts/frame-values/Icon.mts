import { join } from 'node:path';

import { iconSizes } from '../../src/primitives/Icon/Icon.contract.ts';
import { tokens } from '../../src/tamagui.tokens.ts';
import { iconColors } from './lib/iconColors.mts';
import { literal } from './lib/literal.mts';
import type { Target } from './lib/target.mts';
import { rem } from './lib/tokens.mts';

const source = (file: string) => join(import.meta.dirname, '../../src', file);

// Tamagui reads a font size from a font, never from the `size` tokens, so a step states the value of its token.
const sizeOf = (step: string) => {
	if (!Object.hasOwn(tokens.size, step)) {
		throw new Error(`The size scale has no ${step}`);
	}
	return tokens.size[step as keyof typeof tokens.size];
};

const generatePrimitive = () => {
	const glyph = {
		display: 'inline-block',
		flexShrink: 0,
		userSelect: 'none',
		verticalAlign: 'text-bottom',
		letterSpacing: 0,
		fontFamily: 'RocketChat',
		fontWeight: '400',
		fontStyle: 'normal',
		fontVariant: 'normal',
		lineHeight: '1',
		textRendering: 'auto',
		whiteSpace: 'inherit',
		wordWrap: 'inherit',
	};
	const sizes = Object.fromEntries(iconSizes.map((pixels) => [`x${pixels}`, { fontSize: rem(sizeOf(`x${pixels}`)) }]));

	return [`const iconGlyph = ${literal(glyph)} as const;`, `const iconSizes = ${literal(sizes)} as const;`].join('\n\n');
};

export default [
	{ file: source('primitives/Icon/Icon.tsx'), generate: generatePrimitive },
	{ file: source('components/Icon/Icon.tsx'), generate: () => `const iconColors = ${literal(iconColors())} as const;` },
] satisfies Target[];
