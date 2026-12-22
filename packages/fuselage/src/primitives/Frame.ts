import type { GetFinalProps, InferStyleProps, RNTamaguiViewNonStyleProps, StackStyleBase, TamaguiElement, View } from '@tamagui/core';
import type { ReactNode, Ref } from 'react';

export type FrameProps<TVariants> = GetFinalProps<RNTamaguiViewNonStyleProps, StackStyleBase, TVariants> & {
	ref?: Ref<TamaguiElement>;
};

export type FrameStyle = Partial<InferStyleProps<typeof View, object>>;

declare const frameable: unique symbol;

/** What a frame can be declared from: a frameable primitive, or another frame. */
export interface Frameable<TVariants> {
	readonly [frameable]?: [TVariants];
}

/** A box that takes the design system's style values and the variants it declares. */
export interface Frame<TVariants = unknown> extends Frameable<TVariants> {
	(props: FrameProps<TVariants>): ReactNode;
	displayName?: string;
}

/** A primitive that frames can be declared from. */
export type FrameablePrimitive = Frame;
