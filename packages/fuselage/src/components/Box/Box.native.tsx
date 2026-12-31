import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';
import typographyTokens from '@rocket.chat/fuselage-tokens/dist/typography.json';
import { Children } from 'react';
import type { ComponentProps, ElementType, ReactNode } from 'react';
import { Linking } from 'react-native';

import { Image, Pressable, Text, TextField, View } from '../../primitives';

type ViewProps = ComponentProps<typeof View>;
type TextProps = ComponentProps<typeof Text>;
type ImageProps = ComponentProps<typeof Image>;
type TextFieldProps = ComponentProps<typeof TextField>;

export type BoxProps = {
	is?: ElementType;
	className?: string;
	children?: ReactNode;
	fontScale?: string;
	color?: string;
	display?: string;
	flexDirection?: ViewProps['flexDirection'];
	flexWrap?: ViewProps['flexWrap'];
	flexGrow?: number;
	flexShrink?: number;
	flexBasis?: ViewProps['flexBasis'];
	alignItems?: string;
	justifyContent?: string;
	gap?: string | number;
	rowGap?: string | number;
	columnGap?: string | number;
	minWidth?: number | string;
	maxWidth?: number | string;
	width?: number | string;
	height?: number | string;
	overflow?: ViewProps['overflow'];
	padding?: string | number;
	paddingBlock?: string | number;
	paddingInline?: string | number;
	paddingInlineStart?: string | number;
	paddingInlineEnd?: string | number;
	margin?: string | number;
	marginBlock?: string | number;
	marginBlockStart?: string | number;
	marginBlockEnd?: string | number;
	marginInline?: string | number;
	marginInlineStart?: string | number;
	marginInlineEnd?: string | number;
	position?: ViewProps['position'];
	insetBlockStart?: string | number;
	insetBlockEnd?: string | number;
	insetInlineStart?: string | number;
	insetInlineEnd?: string | number;
	zIndex?: number;
	alignSelf?: string;
	minHeight?: number | string;
	maxHeight?: number | string;
	backgroundColor?: string;
	borderWidth?: string | number;
	borderColor?: string;
	borderRadius?: string | number;
	withTruncatedText?: boolean;
	onClick?: (() => void) | undefined;
	onPress?: (() => void) | undefined;
	/** The web-style change callback of an input, for callers shared with the web that read `target.value`. */
	onChange?: (event: { target: { value: string } }) => void;
	onChangeText?: (text: string) => void;
	disabled?: boolean;
	style?: TextProps['style'];
	[key: string]: unknown;
};

const textElements: ReadonlySet<string> = new Set(['span', 'em', 'strong', 'label', 'b', 'i', 'a', 'code']);

const headerElements: ReadonlySet<string> = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const fontScales: Partial<Record<string, { fontSize: number; lineHeight: number; fontWeight: number; letterSpacing: number }>> =
	typographyTokens.fontScale;

const radii: Partial<Record<string, number>> = borderTokens.radius;

/** Reads a color name of `Box` as the theme key it stands for, and any other color as it is. */
const themeColor =
	(prefix: string, ...names: string[]) =>
	(value?: string) => {
		if (!value) return undefined;
		return names.includes(value) ? `${prefix}${value}` : value;
	};

const parseFontColor = themeColor(
	'rcx-font-',
	'default',
	'hint',
	'disabled',
	'annotation',
	'titles-labels',
	'secondary-info',
	'info',
	'danger',
	'white',
);

const parseBackgroundColor = themeColor(
	'rcx-',
	'surface-light',
	'surface-tint',
	'surface-room',
	'surface-neutral',
	'surface-disabled',
	'surface-hover',
	'surface-selected',
	'surface-dark',
	'surface-featured',
	'surface-sidebar',
	'status-background-info',
	'status-background-success',
	'status-background-danger',
	'status-background-warning',
	'status-background-warning-2',
);

const parseStrokeColor = themeColor(
	'rcx-stroke-',
	'extra-light',
	'light',
	'medium',
	'dark',
	'extra-dark',
	'extra-light-highlight',
	'highlight',
	'extra-light-error',
	'error',
);

function parseSpacing(value: string | number | undefined): number | string | undefined {
	if (value === undefined || value === null) return undefined;
	if (typeof value === 'number') return value;
	const match = value.match(/^x(\d+)$/);
	if (match) return parseInt(match[1], 10);
	if (value === 'none') return 0;
	if (value.endsWith('%')) return value;
	const num = Number(value);
	return isNaN(num) ? undefined : num;
}

const parseWidth = (value: string | number | undefined) => (value === 'full' ? '100%' : parseSpacing(value));

const parseBorderWidth = (value: string | number | undefined) => {
	const width = parseSpacing(value);
	return typeof width === 'number' ? width : undefined;
};

const parseRadius = (value: string | number | undefined) => (typeof value === 'string' ? radii[value] : value);

const asIs = (value: unknown) => value;

/** The style each styling prop sets and how its value is read. The specific ones come after the general ones, which they override. */
const viewStyles = {
	flexDirection: ['flexDirection', asIs],
	flexWrap: ['flexWrap', asIs],
	flexGrow: ['flexGrow', asIs],
	flexShrink: ['flexShrink', asIs],
	flexBasis: ['flexBasis', asIs],
	alignItems: ['alignItems', asIs],
	alignSelf: ['alignSelf', asIs],
	justifyContent: ['justifyContent', asIs],
	gap: ['gap', parseSpacing],
	rowGap: ['rowGap', parseSpacing],
	columnGap: ['columnGap', parseSpacing],
	padding: ['padding', parseSpacing],
	paddingBlock: ['paddingVertical', parseSpacing],
	paddingInline: ['paddingHorizontal', parseSpacing],
	paddingInlineStart: ['paddingStart', parseSpacing],
	paddingInlineEnd: ['paddingEnd', parseSpacing],
	margin: ['margin', parseSpacing],
	marginBlock: ['marginVertical', parseSpacing],
	marginBlockStart: ['marginTop', parseSpacing],
	marginBlockEnd: ['marginBottom', parseSpacing],
	marginInline: ['marginHorizontal', parseSpacing],
	marginInlineStart: ['marginStart', parseSpacing],
	marginInlineEnd: ['marginEnd', parseSpacing],
	width: ['width', parseWidth],
	minWidth: ['minWidth', parseSpacing],
	maxWidth: ['maxWidth', parseSpacing],
	height: ['height', parseSpacing],
	minHeight: ['minHeight', parseSpacing],
	maxHeight: ['maxHeight', parseSpacing],
	overflow: ['overflow', asIs],
	position: ['position', asIs],
	insetBlockStart: ['top', parseSpacing],
	insetBlockEnd: ['bottom', parseSpacing],
	insetInlineStart: ['start', parseSpacing],
	insetInlineEnd: ['end', parseSpacing],
	zIndex: ['zIndex', asIs],
	backgroundColor: ['backgroundColor', parseBackgroundColor],
	borderWidth: ['borderWidth', parseBorderWidth],
	borderColor: ['borderColor', parseStrokeColor],
	borderRadius: ['borderRadius', parseRadius],
} as const;

/** Splits the props into the styles a view takes and everything else. */
const splitViewStyle = (props: Record<string, unknown>) => {
	const attributes = { ...props };
	const style: Record<string, unknown> = {};

	for (const [prop, [name, parse]] of Object.entries(viewStyles)) {
		const value = (parse as (value: unknown) => unknown)(attributes[prop]);
		delete attributes[prop];
		if (value !== undefined && value !== null) style[name] = value;
	}

	return { style: style as ViewProps, attributes };
};

/** A line height without a unit multiplies the font size, as in CSS. */
const px = (value: number) => `${value}px` as const;

const buildTextStyle = (fontScale: string | undefined, color: string | undefined) => {
	const scale = fontScale ? fontScales[fontScale] : undefined;

	return {
		...(scale && { ...scale, lineHeight: px(scale.lineHeight), fontWeight: String(scale.fontWeight) }),
		color: parseFontColor(color),
	} as TextProps;
};

function Box({
	is,
	children,
	fontScale,
	color,
	display,
	withTruncatedText,
	onClick,
	onPress,
	onChange,
	onChangeText,
	disabled,
	style,
	...rest
}: BoxProps) {
	const tag = typeof is === 'string' ? is : undefined;
	const isInline = tag !== undefined && textElements.has(tag);
	const isHeader = tag !== undefined && headerElements.has(tag);
	const hidden = display === 'none' ? 'none' : undefined;
	const textStyle = buildTextStyle(fontScale, color);
	const numberOfLines = withTruncatedText ? 1 : undefined;
	let handler = onPress ?? onClick;

	if (tag === 'a' && !handler) {
		const href = rest.href as string | undefined;
		if (href) {
			handler = () => {
				// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
				Linking.openURL(href).catch(() => undefined);
			};
		}
	}

	if (tag === 'img') {
		const src = rest.src as string | undefined;
		if (!src) {
			return null;
		}
		const { objectFit = 'contain' } = Object.assign({}, ...[style].flat()) as Pick<ImageProps, 'objectFit'>;
		return (
			<Image
				src={src}
				width={parseSpacing(rest.width)}
				height={parseSpacing(rest.height) as ImageProps['height']}
				display={hidden}
				objectFit={objectFit}
				aria-label={rest.alt as string | undefined}
				style={style}
			/>
		);
	}

	if (isInline || isHeader) {
		const fontSize = parseSpacing(rest.fontSize as string | number | undefined);
		if (typeof fontSize === 'number') {
			textStyle.fontSize = fontSize;
			textStyle.lineHeight = px(fontSize);
		}
		if (tag === 'code') {
			textStyle.fontFamily = 'monospace';
		}
		if (tag === 'a' && !color) {
			textStyle.color = 'rcx-font-info';
		}
		return (
			<Pressable press={{ onPress: handler, disabled }}>
				<Text {...textStyle} display={hidden} role={isHeader ? 'heading' : undefined} numberOfLines={numberOfLines} style={style}>
					{children}
				</Text>
			</Pressable>
		);
	}

	if (tag === 'input' || tag === 'textarea') {
		const { style: viewStyle, attributes } = splitViewStyle({
			...rest,
			paddingBlock: rest.paddingBlock ?? 'x8',
			paddingInline: rest.paddingInline ?? 'x12',
		});
		const border: ViewProps =
			viewStyle.borderWidth || rest.borderWidth === 'none'
				? {}
				: { borderWidth: 1, borderColor: 'rcx-stroke-light', borderRadius: 'medium' };
		const fieldStyle = { fontSize: 14, ...border, ...viewStyle, ...textStyle } as TextFieldProps;
		return (
			<TextField
				multiline={tag === 'textarea'}
				disabled={disabled}
				placeholderTextColor='rcx-font-hint'
				{...attributes}
				{...fieldStyle}
				display={hidden}
				onChange={(text) => {
					onChangeText?.(text);
					onChange?.({ target: { value: text } });
				}}
				style={style}
			/>
		);
	}

	const { style: viewStyle } = splitViewStyle(rest);

	// CSS lays a flex container out in a row unless told otherwise
	if (display === 'flex' && !viewStyle.flexDirection) {
		viewStyle.flexDirection = 'row';
	}

	const isText = (child: ReactNode) => typeof child === 'string' || typeof child === 'number';
	const toText = (text: ReactNode) => (
		<Text {...textStyle} numberOfLines={numberOfLines}>
			{text}
		</Text>
	);
	// A view cannot hold text directly: text children read as one run, and text mixed with elements is wrapped piece by piece
	const items = Children.toArray(children);
	let content = children;
	if (items.length > 0 && items.every(isText)) {
		content = toText(children);
	} else if (items.some(isText)) {
		content = Children.map(children, (child) => (isText(child) ? toText(child) : child));
	}

	return (
		<Pressable press={{ onPress: handler, disabled }} frame>
			<View {...viewStyle} display={hidden} style={style}>
				{content}
			</View>
		</Pressable>
	);
}

export default Box;
