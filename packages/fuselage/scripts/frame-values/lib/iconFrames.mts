import { literal } from './literal.mts';
import type { Value } from './literal.mts';
import { rem, themed } from './tokens.mts';
import { statusColors, textIconColors } from '../../../src/Theme.ts';
import { iconSizes } from '../../../src/components/Icon/Icon.contract.ts';
import { tokens } from '../../../src/tamagui.tokens.ts';

// Tamagui reads a font size from a font, never from the `size` tokens, so a step states the value of its token.
const sizeOf = (step: string) => {
	if (!Object.hasOwn(tokens.size, step)) {
		throw new Error(`The size scale has no ${step}`);
	}
	return tokens.size[step as keyof typeof tokens.size];
};

/** A glyph of the icon font: what every frame that draws one states, before its own look. */
const glyph: Record<string, Value> = {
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

const sizes = () => Object.fromEntries(iconSizes.map((pixels) => [`x${pixels}`, { fontSize: rem(sizeOf(`x${pixels}`)) }]));

const colors = () =>
	Object.fromEntries(
		[...Object.keys(textIconColors), ...Object.keys(statusColors)].map((name) => [
			name.replace(/^font-/, ''),
			{ color: themed(name as Parameters<typeof themed>[0]) },
		]),
	);

const parts = { Glyph: () => glyph, Sizes: sizes, Colors: colors };

/**
 * The glyph, its size scale and its colors, as constants named after `prefix` (`iconGlyph`, `iconSizes`, `iconColors`), so
 * every frame that draws an icon states the same values as Icon. A frame whose tones are not Icon's leaves out the colors.
 */
export const iconFrames = (prefix: string, include: (keyof typeof parts)[] = ['Glyph', 'Sizes', 'Colors']) =>
	include.map((part) => `const ${prefix}${part} = ${literal(parts[part]())} as const;`).join('\n\n');
