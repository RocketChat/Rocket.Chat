import type { GetFinalProps, InferStyleProps, RNTamaguiViewNonStyleProps, StackStyleBase, TamaguiElement, View } from '@tamagui/core';
import type { ReactNode, Ref } from 'react';

export type FrameProps<TVariants> = GetFinalProps<RNTamaguiViewNonStyleProps, StackStyleBase, TVariants> & {
	ref?: Ref<TamaguiElement>;
};

export type FrameStyle = Partial<InferStyleProps<typeof View, object>>;

/** A box that takes the design system's style values and the variants it declares. */
export interface Frame<TVariants = unknown> {
	(props: FrameProps<TVariants>): ReactNode;
	displayName?: string;
}
