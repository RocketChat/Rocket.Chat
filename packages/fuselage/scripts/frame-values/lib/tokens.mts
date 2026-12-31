import { media } from '../../../src/tamagui.media.ts';
import { media as breakpoints, fontScale as scale, themes, tokens } from '../../../src/tamagui.tokens.ts';
import { unknownConditions, unresolvedTokens } from '../../verify/zero-stylesheet.mjs';
import { Rem } from './literal.mts';

type Unprefixed<Key> = Key extends `rcx-${infer Name}` ? Name : never;

/**
 * The references in a generated section that the Tamagui config cannot resolve: a `$` reference, which Tamagui 3 tokens
 * never take, and a condition the config has no media query for.
 */
export const unresolvedReferences = (body: string): string[] => {
	const references: string[] = unresolvedTokens(body);
	const conditions: string[] = unknownConditions(body, { ...breakpoints, ...media });
	return [...references, ...conditions];
};

// A name a cast smuggled past the types would compile to an invalid CSS value without a diagnostic
const known = <Name extends string>(group: Record<string, unknown>, label: string, name: Name) => {
	if (!Object.hasOwn(group, name)) {
		throw new Error(`The ${label} has no ${name}`);
	}
	return name;
};

/** A color of the theme, as the key a frame reads it by. */
export const themed = (name: Unprefixed<keyof typeof themes.light>) => known(themes.light, 'theme', `rcx-${name}`);

export const space = (name: keyof typeof tokens.space) => known(tokens.space, 'spacing scale', name);

/** A length in `rem` on the web, for one a stylesheet wrote in `rem` that the size scale has no step for. */
export const rem = (pixels: number) => new Rem(pixels);

/** A width or a height on the size scale, in `rem` on the web. One the scale has no step for is a number of pixels. */
export const size = (name: keyof typeof tokens.size) => known(tokens.size, 'size scale', name);

/**
 * The font size, line height, weight and letter spacing of a step of the type scale, for a text frame to spread. The
 * lengths are `rem` on the web.
 */
export const fontScale = (name: keyof typeof scale) => {
	if (!Object.hasOwn(scale, name)) {
		throw new Error(`The type scale has no ${name}`);
	}
	const { fontSize, lineHeight, fontWeight, letterSpacing } = scale[name];
	return { fontSize: rem(fontSize), lineHeight: rem(lineHeight), fontWeight, letterSpacing: rem(letterSpacing) };
};

/** A share of the parent's length, which a number of pixels cannot state. */
export const percent = (value: number) => `${value}%`;

/** A grid track's share of the free space, for a web-only frame. */
export const fraction = (value: number) => `${value}fr`;

/** A width of `value` characters of the element's font, which follows the text and so no pixel count can state. */
export const ch = (value: number) => `${value}ch`;

export const radius = (name: keyof typeof tokens.radius) => known(tokens.radius, 'radius scale', name);

export const zIndex = (name: keyof typeof tokens.zIndex) => known(tokens.zIndex, 'layer scale', name);

/** A width on the border scale. Every border width reads this scale, so one on the spacing scale does not resolve. */
export const borderWidth = (name: keyof typeof tokens.borderWidth) => known(tokens.borderWidth, 'border scale', name);

/** A length the spacing scale has no step for, in pixels. A length on the scale must use `space()`. */
export const offScale = (pixels: number) => {
	if (Object.hasOwn(tokens.space, `x${pixels}`)) {
		throw new Error(`${pixels} is on the spacing scale: use space('x${pixels}')`);
	}
	return pixels;
};

/** A share of white over whatever is under a control drawn on a dark scrim: its hover and press feedback. */
export const veil = (share: number) => `color-mix(in srgb, ${themed('font-pure-white')} ${share}%, transparent)`;
