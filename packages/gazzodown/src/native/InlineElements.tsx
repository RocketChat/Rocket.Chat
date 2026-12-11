import type * as MessageParser from '@rocket.chat/message-parser';
import { useContext, useState, type ReactNode } from 'react';
import { Image, Linking, Text, type TextStyle } from 'react-native';

import { MarkupInteractionContext } from '../MarkupInteractionContext';
import { Emoji } from './Emoji';
import { useMarkupColors, type MarkupColors } from './MarkupThemeContext';
import { mono } from './theme';

export const unsupported = (what: string) => (__DEV__ ? `[${what}: not supported yet] ` : '');

const dangerous = /^\s*(javascript|data|vbscript):/i;

function Spoiler({ children }: { children: ReactNode }) {
	const { colors } = useMarkupColors();
	const [shown, setShown] = useState(false);
	return (
		<Text
			onPress={() => setShown((s) => !s)}
			style={shown ? { backgroundColor: colors.codeBg } : { color: 'transparent', backgroundColor: colors.quoteBar }}
		>
			{children}
		</Text>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function Mention({ kind, name }: { kind: 'user' | 'channel'; name: string }) {
	const { onMention, mentions, channels } = useContext(MarkupInteractionContext);
	const { colors } = useMarkupColors();
	const symbol = kind === 'user' ? '@' : '#';
	const special = kind === 'user' && (name === 'all' || name === 'here');
	const resolved =
		// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unavailable in web workspace
		kind === 'user' ? !mentions || mentions.some((m) => m.username === name) : !channels || channels.some((c) => c.name === name);
	if (!resolved && !special) return <Text>{symbol + name}</Text>;
	return (
		<Text
			// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- react-native types unavailable in web workspace
			onPress={special || !onMention ? undefined : () => onMention({ kind, name })}
			style={{ color: special ? colors.mentionAll : colors.mention, backgroundColor: special ? colors.mentionAllBg : colors.mentionBg }}
		>
			{symbol + name}
		</Text>
	);
}

const formats: Record<string, Intl.DateTimeFormatOptions> = {
	t: { timeStyle: 'short' },
	T: { timeStyle: 'medium' },
	d: { dateStyle: 'short' },
	D: { dateStyle: 'long' },
	f: { dateStyle: 'long', timeStyle: 'short' },
	F: { dateStyle: 'full', timeStyle: 'short' },
	R: { dateStyle: 'medium', timeStyle: 'short' },
};

const timestampText = ({ timestamp, format }: MessageParser.Timestamp['value']) => {
	const date = new Date(Number(timestamp) * 1000);
	return Number.isNaN(date.getTime()) ? timestamp : new Intl.DateTimeFormat(undefined, formats[format] ?? formats.f).format(date);
};

type InlineTheme = {
	body: { fontSize: number; lineHeight: number; color: string };
	colors: MarkupColors;
};

const link = (src: string, children: ReactNode, key: number, linkColor: string) => (
	<Text
		key={key}
		// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- react-native types unavailable in web workspace
		onPress={dangerous.test(src) ? undefined : () => Linking.openURL(src).catch(() => undefined)}
		style={{ color: linkColor, textDecorationLine: 'underline' }}
	>
		{children}
	</Text>
);

const styled = (key: number, style: TextStyle, children: ReactNode) => (
	<Text key={key} style={style}>
		{children}
	</Text>
);

// ponytail: Image inside Text needs fixed dimensions; dynamic resize via InlineImage component.
// Ceiling: always 280×158 until loaded; upgrade to block-level rendering for standalone images if needed.
const maxImgW = 280;
const defaultImgH = 158;

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function InlineImage({ src, label }: { src: string; label: MessageParser.Markup }) {
	const [size, setSize] = useState<{ w: number; h: number }>();
	if (dangerous.test(src)) return null;
	// oxlint-disable-next-line typescript/no-unsafe-return -- react-native types unavailable in web workspace
	const alt = Array.isArray(label) ? label.map((n) => ('value' in n && typeof n.value === 'string' ? n.value : '')).join('') : '';
	return (
		// oxlint-disable-next-line typescript/no-unsafe-return, typescript/no-unsafe-call -- react-native types unavailable in web workspace
		<Text onPress={() => Linking.openURL(src).catch(() => undefined)} accessibilityRole='link'>
			<Image
				source={{ uri: src }}
				onLoad={(e: { nativeEvent: { source: { width: number; height: number } } }) => {
					const { width, height } = e.nativeEvent.source;
					if (width > 0 && height > 0) {
						const scale = Math.min(1, maxImgW / width);
						setSize({ w: Math.round(width * scale), h: Math.round(height * scale) });
					}
				}}
				resizeMode='contain'
				accessibilityLabel={alt}
				style={{ width: size?.w ?? maxImgW, height: size?.h ?? defaultImgH, borderRadius: 4 }}
			/>
		</Text>
	);
}

export function renderInlines(
	nodes: ReadonlyArray<MessageParser.Inlines | MessageParser.Markup> | undefined,
	theme?: InlineTheme,
): ReactNode[] {
	if (!Array.isArray(nodes)) return [];
	const bodyFontSize = theme?.body.fontSize ?? 14;
	const codeBg = theme?.colors.codeBg ?? 'transparent';
	const linkColor = theme?.colors.link ?? '#1d74f5';
	return nodes.map((node, i): ReactNode => {
		switch (node.type) {
			case 'PLAIN_TEXT':
				// oxlint-disable-next-line typescript/no-unsafe-return -- react-native types unavailable in web workspace
				return node.value;
			case 'BOLD':
				return styled(i, { fontWeight: '700' }, renderInlines(node.value, theme));
			case 'ITALIC':
				return styled(i, { fontStyle: 'italic' }, renderInlines(node.value, theme));
			case 'STRIKE':
				return styled(i, { textDecorationLine: 'line-through' }, renderInlines(node.value, theme));
			case 'INLINE_CODE':
				return styled(i, { fontFamily: mono, fontSize: bodyFontSize - 1, backgroundColor: codeBg }, node.value.value);
			case 'LINK':
				return link(
					node.value.src.value,
					renderInlines(Array.isArray(node.value.label) ? node.value.label : [node.value.label], theme),
					i,
					linkColor,
				);
			case 'IMAGE':
				return <InlineImage key={i} src={node.value.src.value} label={node.value.label} />;
			case 'MENTION_USER':
				return <Mention key={i} kind='user' name={node.value.value} />;
			case 'MENTION_CHANNEL':
				return <Mention key={i} kind='channel' name={node.value.value} />;
			case 'EMOJI':
				return <Emoji key={i} emoji={node} />;
			case 'SPOILER':
				return <Spoiler key={i}>{renderInlines(node.value, theme)}</Spoiler>;
			case 'COLOR': {
				const { r, g, b, a } = node.value;
				const css = `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(2)})`;
				return (
					<Text key={i}>
						<Text style={{ color: css }}>{'■ '}</Text>
						{css}
					</Text>
				);
			}
			case 'TIMESTAMP':
				return <Text key={i}>{timestampText(node.value)}</Text>;
			case 'INLINE_KATEX':
				return styled(i, { fontFamily: mono }, unsupported('katex') + node.value);
			default: {
				const { value } = node as { value?: unknown };
				if (Array.isArray(value)) return <Text key={i}>{renderInlines(value, theme)}</Text>;
				return typeof value === 'string' ? value : null;
			}
		}
	});
}
