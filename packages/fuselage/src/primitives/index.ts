// The zero-runtime build replaces this module with `@tamagui/core`, so an export here has a runtime value only if it is the Tamagui export of the same name
import {
	styled as tamaguiStyled,
	Text as TamaguiText,
	View as TamaguiView,
	type GetFinalProps,
	type InferStyleProps,
	type RNTamaguiTextNonStyleProps,
	type RNTamaguiViewNonStyleProps,
	type StackStyleBase,
	type TamaguiElement,
	type TamaguiTextElement,
	type TextStylePropsBase,
} from '@tamagui/core';
import type { ReactElement, ReactNode, Ref } from 'react';

type FrameKind = 'box' | 'text';

/** On native, text does not inherit a font from the box around it. */
type NoFont = {
	[TStyle in 'font' | 'fontFamily' | 'fontSize' | 'fontStyle' | 'fontVariant' | 'fontWeight' | 'letterSpacing' | 'lineHeight']?: never;
};

type FrameProps<TVariants, TKind extends FrameKind> = {
	box: GetFinalProps<RNTamaguiViewNonStyleProps, StackStyleBase, TVariants> & NoFont & { ref?: Ref<TamaguiElement> };
	text: GetFinalProps<RNTamaguiTextNonStyleProps, TextStylePropsBase, TVariants> & { ref?: Ref<TamaguiTextElement> };
}[TKind];

type FrameStyle<TKind extends FrameKind> = {
	box: Omit<Partial<InferStyleProps<typeof TamaguiView, object>>, keyof NoFont>;
	text: Partial<InferStyleProps<typeof TamaguiText, object>>;
}[TKind];

/** An element that takes the design system's style values and the variants it declares. */
export interface Frame<TVariants = unknown, TKind extends FrameKind = 'box'> {
	(props: FrameProps<TVariants, TKind>): ReactNode;
	displayName?: string;
}

declare const primitive: unique symbol;

/** What a frame can be declared from. A frame is not one: the zero-runtime compiler cannot lower a frame made from another. */
export interface Primitive<TKind extends FrameKind> {
	readonly [primitive]: TKind;
}

type VariantTable = Record<string, Record<string, object>>;

/** The table with every value checked against the style props, a misspelled key in a shared constant included. */
type StylesOnly<TTable, TStyle> = {
	[TVariant in keyof TTable]: {
		[TOption in keyof TTable[TVariant]]: TStyle & Partial<Record<Exclude<keyof TTable[TVariant][TOption], keyof TStyle>, never>>;
	};
};

type VariantProps<TTable> = {
	[TVariant in keyof TTable]?: keyof TTable[TVariant] extends infer TOption
		? TOption extends 'true' | 'false'
			? boolean
			: TOption
		: never;
};

type FrameOptions<TTable, TKind extends FrameKind> = Omit<FrameProps<object, TKind>, keyof TTable | 'render'> & {
	/** The tag the frame is on the web, when no element is given where it renders. */
	render?: string | ReactElement;
	variants?: TTable & NoInfer<StylesOnly<TTable, FrameStyle<TKind>>>;
};

/** The box every layout frame is made of. */
export const View = TamaguiView as unknown as Frame & Primitive<'box'>;

/** The text every frame that sets a font is made of. */
export const Text = TamaguiText as unknown as Frame<unknown, 'text'> & Primitive<'text'>;

/** Declares a frame: a `View` or a `Text` with its own look and variants. */
export const styled = tamaguiStyled as unknown as <TKind extends FrameKind, const TTable extends VariantTable = Record<never, never>>(
	base: Primitive<TKind>,
	options: FrameOptions<TTable, NoInfer<TKind>>,
) => Frame<VariantProps<TTable>, TKind>;
