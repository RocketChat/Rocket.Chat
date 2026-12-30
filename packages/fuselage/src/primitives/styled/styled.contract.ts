import type { FlatStyleValue } from '@tamagui/core';
import type { ReactElement } from 'react';

import type { Frame, FrameKind, FrameProps, FrameStyle, Frameable } from '../Frame';

type VariantTable = Record<string, Record<string, object>>;

type Only<TLook, TStyle> = TStyle & Partial<Record<Exclude<keyof TLook, keyof TStyle>, never>>;

/**
 * The table with every value checked against the style props, a misspelled key in a shared constant included. A style prop
 * that names a variant of the base is that variant, so only the variant of the same name sets it.
 */
type StylesOnly<TTable, TStyle, TBaseVariant extends PropertyKey> = {
	[TVariant in keyof TTable]: {
		[TOption in keyof TTable[TVariant]]: Only<TTable[TVariant][TOption], Omit<TStyle, Exclude<TBaseVariant, TVariant>>>;
	};
};

type VariantProps<TTable> = {
	[TVariant in keyof TTable]?: keyof TTable[TVariant] extends infer TOption
		? TOption extends 'true' | 'false'
			? boolean
			: TOption
		: never;
};

/** The variants of a frame and those of its base. A variant that both declare takes the options of either. */
type WithBase<TBase, TTable> = Omit<TBase, keyof TTable> & {
	[TVariant in keyof TTable]?: VariantProps<TTable>[TVariant] | (TVariant extends keyof TBase ? TBase[TVariant] : never);
};

/** An icon gets its name, title and ref where it is rendered, and its element and its scale are its own: a frame of one sets none of them. */
type IconOptions = { name?: never; title?: never; ref?: never; render?: never; variants?: { name?: never; size?: never } };

type FrameOptions<TTable, TBase, TKind extends FrameKind> = Omit<
	FrameProps<object, TKind>,
	keyof TTable | keyof TBase | 'render' | (TKind extends 'icon' ? 'name' : never)
> & {
	[TVariant in keyof TBase]?: FlatStyleValue<NonNullable<TBase[TVariant]>>;
} & {
	/** The tag the frame is on the web, when no element is given where it renders. */
	render?: string | ReactElement;
	variants?: TTable & NoInfer<StylesOnly<TTable, FrameStyle<TKind>, keyof TBase>>;
} & (TKind extends 'icon' ? IconOptions : unknown);

// `any` stands for the kind of a base declared in place, `styled(styled(…), …)`, until TypeScript infers it
export type Styled = <TBase, TKind extends FrameKind = any, const TTable extends VariantTable = Record<never, never>>(
	base: Frameable<TBase, TKind>,
	options: FrameOptions<TTable, NoInfer<TBase>, NoInfer<TKind>>,
) => Frame<WithBase<TBase, TTable>, TKind>;
