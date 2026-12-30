import type { View } from '@tamagui/core';
import type { ReactElement } from 'react';

import type { Frame, FrameProps, FrameStyle } from '../Frame';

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

export type Styled = <const TTable extends VariantTable = Record<never, never>>(
	base: typeof View,
	options: FrameOptions<TTable>,
) => Frame<VariantProps<TTable>>;
