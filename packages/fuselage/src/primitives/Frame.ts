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

export type FrameKind = 'view' | 'text';

/** On native, text does not inherit a font from the box around it. */
type NoFont = {
	[TStyle in 'font' | 'fontFamily' | 'fontSize' | 'fontStyle' | 'fontVariant' | 'fontWeight' | 'letterSpacing' | 'lineHeight']?: never;
};

export type FrameProps<TVariants, TKind extends FrameKind> = {
	view: GetFinalProps<RNTamaguiViewNonStyleProps, StackStyleBase, TVariants> & NoFont & { ref?: Ref<TamaguiElement> };
	text: GetFinalProps<RNTamaguiTextNonStyleProps, TextStylePropsBase, TVariants> & { ref?: Ref<TamaguiTextElement> };
}[TKind];

export type FrameStyle<TKind extends FrameKind> = {
	view: Omit<Partial<InferStyleProps<typeof View, object>>, keyof NoFont>;
	text: Partial<InferStyleProps<typeof Text, object>>;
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

/** A primitive that frames can be declared from. */
export type FrameablePrimitive<TKind extends FrameKind> = Frame<unknown, TKind>;
