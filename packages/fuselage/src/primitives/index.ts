// The zero-runtime build replaces this module with `@tamagui/core`, so an export here has a runtime value only if it is the Tamagui export of the same name
import {
	styled as tamaguiStyled,
	View as TamaguiView,
	type GetFinalProps,
	type InferStyleProps,
	type RNTamaguiViewNonStyleProps,
	type StackStyleBase,
	type TamaguiElement,
} from '@tamagui/core';
import type { ReactElement, ReactNode, Ref } from 'react';

type FrameProps<TVariants> = GetFinalProps<RNTamaguiViewNonStyleProps, StackStyleBase, TVariants> & {
	ref?: Ref<TamaguiElement>;
};

type FrameStyle = Partial<InferStyleProps<typeof TamaguiView, object>>;

/** A box that takes the design system's style values and the variants it declares. */
export interface Frame<TVariants = unknown> {
	(props: FrameProps<TVariants>): ReactNode;
	displayName?: string;
}

declare const primitive: unique symbol;

/** What a frame can be declared from. A frame is not one: the zero-runtime compiler cannot lower a frame made from another. */
export interface Primitive {
	readonly [primitive]: true;
}

type VariantTable = Record<string, Record<string, object>>;

/** The table with every value checked against the style props, a misspelled key in a shared constant included. */
type StylesOnly<TTable> = {
	[TVariant in keyof TTable]: {
		[TOption in keyof TTable[TVariant]]: FrameStyle & Partial<Record<Exclude<keyof TTable[TVariant][TOption], keyof FrameStyle>, never>>;
	};
};

type VariantProps<TTable> = {
	[TVariant in keyof TTable]?: keyof TTable[TVariant] extends infer TOption
		? TOption extends 'true' | 'false'
			? boolean
			: TOption
		: never;
};

type FrameOptions<TTable> = Omit<FrameProps<object>, keyof TTable | 'render'> & {
	/** The tag the frame is on the web, when no element is given where it renders. */
	render?: string | ReactElement;
	variants?: TTable & NoInfer<StylesOnly<TTable>>;
};

/** The box every layout frame is made of. */
export const View = TamaguiView as unknown as Frame & Primitive;

/** Declares a frame: a `View` with its own look and variants. */
export const styled = tamaguiStyled as unknown as <const TTable extends VariantTable = Record<never, never>>(
	base: Primitive,
	options: FrameOptions<TTable>,
) => Frame<VariantProps<TTable>>;
