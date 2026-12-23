import { styled as tamaguiStyled } from '@tamagui/core';
import type { ReactElement } from 'react';

import type { Frame, FrameKind, FrameProps, FrameStyle, Primitive } from './Frame';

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

/** Declares a frame: a `View`, a `Text` or an `Image` with its own look and variants. */
export const styled = tamaguiStyled as unknown as Styled;
