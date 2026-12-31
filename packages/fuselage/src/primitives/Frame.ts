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
import type { AriaRole, ReactNode, Ref } from 'react';

import type { Handle } from '../types/Attributes.contract';
import type { IconContract } from './Icon/Icon.contract';
import type { TextFieldProps } from './TextField/TextField';

export type FrameKind = 'view' | 'text' | 'icon' | 'image' | 'textField';

/** On native, text does not inherit a font from the box around it. */
type NoFont = {
	[TStyle in 'font' | 'fontFamily' | 'fontSize' | 'fontStyle' | 'fontVariant' | 'fontWeight' | 'letterSpacing' | 'lineHeight']?: never;
};

type ViewProps<TVariants> = GetFinalProps<RNTamaguiViewNonStyleProps, StackStyleBase, TVariants> & NoFont & { ref?: Ref<TamaguiElement> };

type ViewStyle = Omit<Partial<InferStyleProps<typeof View, object>>, keyof NoFont>;

type TextProps<TVariants> = GetFinalProps<RNTamaguiTextNonStyleProps, TextStylePropsBase, TVariants>;

type TextStyle = Partial<InferStyleProps<typeof Text, object>>;

/** How an icon is drawn is its own business: to a frame it is a box with a color. */
type IconStyle = ViewStyle & Pick<TextStyle, 'color'>;

type PlaceholderStyle = { placeholderTextColor?: TextStyle['color'] };

export type FrameProps<TVariants, TKind extends FrameKind> = {
	view: ViewProps<TVariants>;
	text: TextProps<TVariants> & { ref?: Ref<TamaguiTextElement> };
	icon: Omit<ViewProps<TVariants>, keyof IconContract | 'ref' | 'render'> &
		Pick<TextStyle, 'color'> &
		IconContract & { title?: string; ref?: Ref<Handle>; children?: never };
	image: Omit<ViewProps<TVariants>, 'role' | 'ref'> & { src?: string; alt?: string; role?: AriaRole; ref?: Ref<Handle>; children?: never };
	textField: Omit<TextProps<TVariants>, keyof TextFieldProps> & PlaceholderStyle & TextFieldProps & { children?: never };
}[TKind];

export type FrameStyle<TKind extends FrameKind> = {
	view: ViewStyle;
	text: TextStyle;
	icon: IconStyle;
	image: ViewStyle;
	textField: TextStyle & PlaceholderStyle;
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
