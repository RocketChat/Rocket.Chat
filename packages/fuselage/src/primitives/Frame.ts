import type {
	GetFinalProps,
	InferStyleProps,
	RNTamaguiTextNonStyleProps,
	RNTamaguiViewNonStyleProps,
	StackStyleBase,
	TamaguiElement,
	TamaguiTextElement,
	Text,
	TextStylePropsBase,
	View,
} from '@tamagui/core';
import type { ReactElement, ReactNode, Ref } from 'react';

export type FrameKind = 'box' | 'text' | 'image';

/** On native, text does not inherit a font from the box around it. */
type NoFont = {
	[TStyle in 'font' | 'fontFamily' | 'fontSize' | 'fontStyle' | 'fontVariant' | 'fontWeight' | 'letterSpacing' | 'lineHeight']?: never;
};

type BoxProps<TVariants> = GetFinalProps<RNTamaguiViewNonStyleProps, StackStyleBase, TVariants> & NoFont & { ref?: Ref<TamaguiElement> };

type BoxStyle = Omit<Partial<InferStyleProps<typeof View, object>>, keyof NoFont>;

export type FrameProps<TVariants, TKind extends FrameKind> = {
	box: BoxProps<TVariants>;
	text: GetFinalProps<RNTamaguiTextNonStyleProps, TextStylePropsBase, TVariants> & { ref?: Ref<TamaguiTextElement> };
	image: BoxProps<TVariants> & { src?: string; alt?: string; children?: never };
}[TKind];

export type FrameStyle<TKind extends FrameKind> = {
	box: BoxStyle;
	text: Partial<InferStyleProps<typeof Text, object>>;
	image: BoxStyle;
}[TKind];

/** An element that takes the design system's style values and the variants it declares. */
export interface Frame<TVariants = unknown, TKind extends FrameKind = 'box'> {
	(props: FrameProps<TVariants, TKind>): ReactNode;
	displayName?: string;
}

declare const primitive: unique symbol;

/** What a frame can be declared from. A frame is one only when `bases.ts` exports it: the zero-runtime compiler cannot lower a frame made from any other. */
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

export type Styled = <TKind extends FrameKind, const TTable extends VariantTable = Record<never, never>>(
	base: Primitive<TKind>,
	options: FrameOptions<TTable, NoInfer<TKind>>,
) => Frame<VariantProps<TTable>, TKind>;
