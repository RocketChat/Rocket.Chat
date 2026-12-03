import type { ElementType, ReactNode } from 'react';
import { Image, Linking, Pressable, TextInput, View, Text, type ViewStyle, type TextStyle, type StyleProp } from 'react-native';
import typographyTokens from '@rocket.chat/fuselage-tokens/dist/typography.json';
import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import borderTokens from '@rocket.chat/fuselage-tokens/dist/border.json';

const font = fontTokens.light;
const { fontScale: scales } = typographyTokens;
const { radius } = borderTokens;

type FontScaleKey = keyof typeof scales;
type RadiusKey = keyof typeof radius;

const textElements: ReadonlySet<string> = new Set(['span', 'em', 'strong', 'label', 'b', 'i', 'a', 'code']);

const headerElements: ReadonlySet<string> = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);

const colorMap: Record<string, string> = {
	default: font.default,
	hint: font.hint,
	disabled: font.disabled,
	annotation: font.annotation,
	'titles-labels': font.titlesLabels,
	'secondary-info': font.secondaryInfo,
	info: font.info,
	danger: font.danger,
	white: font.white,
};

function parseSpacing(value: string | number | undefined): number | undefined {
	if (value === undefined || value === null) return undefined;
	if (typeof value === 'number') return value;
	const match = value.match(/^x(\d+)$/);
	if (match) return parseInt(match[1], 10);
	if (value === 'none') return 0;
	if (value.endsWith('%')) return value as unknown as number;
	const num = Number(value);
	return isNaN(num) ? undefined : num;
}

export type BoxProps = {
	is?: ElementType;
	className?: string;
	children?: ReactNode;
	fontScale?: string;
	color?: string;
	display?: string;
	flexDirection?: ViewStyle['flexDirection'];
	flexWrap?: ViewStyle['flexWrap'];
	flexGrow?: number;
	flexShrink?: number;
	flexBasis?: ViewStyle['flexBasis'];
	alignItems?: string;
	justifyContent?: string;
	gap?: string | number;
	rowGap?: string | number;
	columnGap?: string | number;
	minWidth?: number | string;
	maxWidth?: number | string;
	width?: number | string;
	height?: number | string;
	overflow?: ViewStyle['overflow'];
	marginBlockStart?: number;
	marginBlockEnd?: number;
	borderRadius?: string | number;
	withTruncatedText?: boolean;
	onClick?: (() => void) | undefined;
	onPress?: (() => void) | undefined;
	disabled?: boolean;
	style?: StyleProp<ViewStyle | TextStyle>;
	[key: string]: unknown;
};

function resolveColor(value: string | undefined): string | undefined {
	if (!value) return undefined;
	return colorMap[value] ?? value;
}

function resolveRadius(value: string | number | undefined): number | undefined {
	if (value === undefined) return undefined;
	if (typeof value === 'number') return value;
	return (radius as Record<string, number>)[value];
}

function buildViewStyle(props: BoxProps): ViewStyle {
	const s: ViewStyle = {};
	if (props.flexDirection) s.flexDirection = props.flexDirection;
	if (props.flexWrap) s.flexWrap = props.flexWrap;
	if (props.flexGrow !== undefined) s.flexGrow = props.flexGrow;
	if (props.flexShrink !== undefined) s.flexShrink = props.flexShrink;
	if (props.flexBasis !== undefined) s.flexBasis = props.flexBasis;
	if (props.alignItems) s.alignItems = props.alignItems as ViewStyle['alignItems'];
	if (props.justifyContent) s.justifyContent = props.justifyContent as ViewStyle['justifyContent'];

	const g = parseSpacing(props.gap);
	if (g !== undefined) s.gap = g;
	const rg = parseSpacing(props.rowGap);
	if (rg !== undefined) s.rowGap = rg;
	const cg = parseSpacing(props.columnGap);
	if (cg !== undefined) s.columnGap = cg;

	if (props.minWidth !== undefined) s.minWidth = parseSpacing(props.minWidth) as ViewStyle['minWidth'];
	if (props.maxWidth !== undefined) s.maxWidth = parseSpacing(props.maxWidth) as ViewStyle['maxWidth'];
	if (props.width !== undefined) s.width = parseSpacing(props.width) as ViewStyle['width'];
	if (props.height !== undefined) s.height = parseSpacing(props.height) as ViewStyle['height'];
	if (props.overflow) s.overflow = props.overflow;
	if (props.marginBlockStart !== undefined) s.marginTop = props.marginBlockStart;
	if (props.marginBlockEnd !== undefined) s.marginBottom = props.marginBlockEnd;

	const r = resolveRadius(props.borderRadius);
	if (r !== undefined) s.borderRadius = r;

	return s;
}

function buildTextStyle(fontScale: string | undefined, color: string | undefined): TextStyle {
	const s: TextStyle = {};
	if (fontScale) {
		const scale = (scales as Record<string, { fontSize: number; lineHeight: number; fontWeight: number; letterSpacing: number }>)[fontScale];
		if (scale) {
			s.fontSize = scale.fontSize;
			s.lineHeight = scale.lineHeight;
			s.fontWeight = scale.fontWeight.toString() as TextStyle['fontWeight'];
			s.letterSpacing = scale.letterSpacing;
		}
	}
	const c = resolveColor(color);
	if (c) s.color = c;
	return s;
}

function Box({ is, children, fontScale, color, display, withTruncatedText, onClick, onPress, disabled, style, ...rest }: BoxProps) {
	if (display === 'none') return null;

	const tag = typeof is === 'string' ? is : undefined;
	const isInline = tag !== undefined && textElements.has(tag);
	const isHeader = tag !== undefined && headerElements.has(tag);
	let handler = onPress ?? onClick;

	if (tag === 'a' && !handler) {
		const href = rest.href as string | undefined;
		if (href) {
			handler = () => {
				Linking.openURL(href).catch(() => {});
			};
		}
	}

	if (tag === 'img') {
		const src = rest.src as string | undefined;
		if (src) {
			const imgWidth = parseSpacing(rest.width as string | number);
			const imgHeight = parseSpacing(rest.height as string | number);
			return (
				<Image
					source={{ uri: src }}
					style={[{ width: imgWidth ?? undefined, height: imgHeight ?? undefined }, style as any]}
					resizeMode='contain'
					accessibilityLabel={rest.alt as string | undefined}
				/>
			);
		}
		return null;
	}

	if (isInline || isHeader) {
		const textStyle = buildTextStyle(fontScale, color);
		const restFontSize = rest.fontSize;
		if (restFontSize !== undefined) {
			const parsed = parseSpacing(restFontSize as string | number);
			if (parsed) {
				textStyle.fontSize = parsed as number;
				textStyle.lineHeight = parsed as number;
			}
		}
		if (tag === 'code') {
			textStyle.fontFamily = 'monospace';
		}
		if (tag === 'a' && !color) {
			textStyle.color = font.info;
		}
		const textElement = (
			<Text
				style={[textStyle, style as TextStyle]}
				numberOfLines={withTruncatedText ? 1 : undefined}
				accessibilityRole={isHeader ? 'header' : undefined}
			>
				{children}
			</Text>
		);
		if (handler) {
			return (
				<Pressable onPress={handler} disabled={disabled}>
					{textElement}
				</Pressable>
			);
		}
		return textElement;
	}

	if (tag === 'input' || tag === 'textarea') {
		return (
			<TextInput
				multiline={tag === 'textarea'}
				editable={!disabled}
				style={[{ borderWidth: 1, borderColor: '#cbced1', borderRadius: 4, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14 }, style as TextStyle]}
				{...(rest as Record<string, unknown>)}
			/>
		);
	}

	const viewStyle = buildViewStyle(rest as BoxProps);

	if (handler) {
		return (
			<Pressable onPress={handler} disabled={disabled} style={[viewStyle, style as ViewStyle]}>
				{children}
			</Pressable>
		);
	}

	return <View style={[viewStyle, style as ViewStyle]}>{children}</View>;
}

export default Box;
