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
import type { ReactNode, Ref } from 'react';

export type FrameKind = 'view' | 'text' | 'image';

/** On native, text does not inherit a font from the box around it. */
type NoFont = {
	[TStyle in 'font' | 'fontFamily' | 'fontSize' | 'fontStyle' | 'fontVariant' | 'fontWeight' | 'letterSpacing' | 'lineHeight']?: never;
};

type ViewProps<TVariants> = GetFinalProps<RNTamaguiViewNonStyleProps, StackStyleBase, TVariants> & NoFont & { ref?: Ref<TamaguiElement> };

type ViewStyle = Omit<Partial<InferStyleProps<typeof View, object>>, keyof NoFont>;

export type FrameProps<TVariants, TKind extends FrameKind> = {
	view: ViewProps<TVariants>;
	text: GetFinalProps<RNTamaguiTextNonStyleProps, TextStylePropsBase, TVariants> & { ref?: Ref<TamaguiTextElement> };
	image: ViewProps<TVariants> & { src?: string; alt?: string; children?: never };
}[TKind];

export type FrameStyle<TKind extends FrameKind> = {
	view: ViewStyle;
	text: Partial<InferStyleProps<typeof Text, object>>;
	image: ViewStyle;
}[TKind];

declare const frameable: unique symbol;

/** What a frame can be declared from: a frameable primitive, or another frame. */
export interface Frameable<TVariants, TKind extends FrameKind> {
	readonly [frameable]?: [TVariants, TKind];
}

/** An element that takes the design system's style values and the variants it declares. */
export interface Frame<TVariants = unknown, TKind extends FrameKind = 'view'> extends Frameable<TVariants, TKind> {
	(props: FrameProps<TVariants, TKind>): ReactNode;
	displayName?: string;
}

/** A primitive that frames can be declared from. Only what `bases.ts` exports is one: the zero-runtime compiler has to load it. */
export type FrameablePrimitive<TKind extends FrameKind> = Frame<unknown, TKind>;
