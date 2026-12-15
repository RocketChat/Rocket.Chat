import { Divider } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';
import { memo, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Emoji } from './native/Emoji';
import { renderInlines, unsupported } from './native/InlineElements';
import { MarkupThemeContext } from './native/MarkupThemeContext';
import { headingSize, mono, useMarkupTheme } from './native/theme';

export type MarkupProps = {
	tokens: MessageParser.Root;
	source?: string;
};

const gap = 4;

function P({ children, body }: { children: ReactNode; body: { fontSize: number; lineHeight: number; color: string } }) {
	return <Text style={body}>{children}</Text>;
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function CodeBlock({
	lines,
	body,
	colors,
}: {
	lines: MessageParser.CodeLine[];
	body: { color: string };
	colors: { codeBg: string; codeBorder: string };
}) {
	return (
		<View style={{ backgroundColor: colors.codeBg, borderColor: colors.codeBorder, borderWidth: 1, borderRadius: 4 }}>
			<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 8 }}>
				<Text style={{ fontFamily: mono, fontSize: 12, lineHeight: 18, color: body.color }}>
					{lines.map((l) => l.value.value).join('\n')}
				</Text>
			</ScrollView>
		</View>
	);
}

type ListEntry = MessageParser.ListItem | MessageParser.Task;

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function List({
	kind,
	items,
	body,
	colors,
}: {
	kind: 'ordered' | 'unordered' | 'tasks';
	items: ReadonlyArray<ListEntry>;
	body: { fontSize: number; lineHeight: number; color: string };
	colors: { codeBg: string; codeBorder: string; quoteBar: string; link: string; mention: string; mentionBg: string; muted: string };
}) {
	return (
		<View style={{ gap: 2 }}>
			{items.map((item, i) => {
				let marker = '•';
				if (kind === 'tasks') marker = 'status' in item && item.status ? '☑' : '☐';
				else if (kind === 'ordered') marker = `${('number' in item && item.number) || i + 1}.`;
				return (
					<View key={i}>
						<View style={{ flexDirection: 'row' }}>
							<Text style={[body, { width: kind === 'ordered' ? 28 : 20 }]}>{marker}</Text>
							<Text style={[body, { flex: 1 }]}>{renderInlines(item.value, { body, colors })}</Text>
						</View>
						{item.nested?.length ? (
							<View style={{ paddingLeft: 20 }}>
								{item.nested.map((n, j) => (
									<NestedList key={j} list={n} body={body} colors={colors} />
								))}
							</View>
						) : null}
					</View>
				);
			})}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function NestedList({
	list,
	body,
	colors,
}: {
	list: MessageParser.NestedList;
	body: { fontSize: number; lineHeight: number; color: string };
	colors: { codeBg: string; codeBorder: string; quoteBar: string; link: string; mention: string; mentionBg: string; muted: string };
}) {
	if (list.type === 'ORDERED_LIST') return <List kind='ordered' items={list.value} body={body} colors={colors} />;
	if (list.type === 'UNORDERED_LIST') return <List kind='unordered' items={list.value} body={body} colors={colors} />;
	return <List kind='tasks' items={list.value} body={body} colors={colors} />;
}

const alignMap = { left: 'flex-start', center: 'center', right: 'flex-end' } as const;

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function TableRow({
	cells,
	header,
	body,
	colors,
}: {
	cells: MessageParser.TableCell[];
	header?: boolean;
	body: { fontSize: number; lineHeight: number; color: string };
	colors: { codeBg: string; codeBorder: string; quoteBar: string; link: string; mention: string; mentionBg: string; muted: string };
}) {
	return (
		<View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.codeBorder }}>
			{cells.map((cell, i) => (
				<View key={i} style={{ flex: 1, padding: 6, alignItems: alignMap[cell.align ?? 'left'] }}>
					<Text style={[body, { fontSize: 13 }, header && { fontWeight: '700' }]}>{renderInlines(cell.value, { body, colors })}</Text>
				</View>
			))}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function Table({
	table,
	body,
	colors,
}: {
	table: MessageParser.Table['value'];
	body: { fontSize: number; lineHeight: number; color: string };
	colors: { codeBg: string; codeBorder: string; quoteBar: string; link: string; mention: string; mentionBg: string; muted: string };
}) {
	return (
		<ScrollView horizontal showsHorizontalScrollIndicator={false}>
			<View style={{ borderWidth: 1, borderColor: colors.codeBorder, borderRadius: 4, minWidth: '100%' }}>
				<TableRow cells={table.header} header body={body} colors={colors} />
				{table.rows.map((row, i) => (
					<TableRow key={i} cells={row.value} body={body} colors={colors} />
				))}
			</View>
		</ScrollView>
	);
}

type ThemeColors = {
	codeBg: string;
	codeBorder: string;
	quoteBar: string;
	link: string;
	mention: string;
	mentionBg: string;
	muted: string;
};
type ThemeBody = { fontSize: number; lineHeight: number; color: string };

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function Block({
	block,
	source,
	body,
	colors,
}: {
	block: MessageParser.Root[number];
	source?: string;
	body: ThemeBody;
	colors: ThemeColors;
}) {
	switch (block.type) {
		case 'BIG_EMOJI':
			return (
				<View style={{ flexDirection: 'row' }}>
					{block.value.map((e, i) => (
						<Emoji key={i} emoji={e} big />
					))}
				</View>
			);
		case 'PARAGRAPH':
			return <P body={body}>{renderInlines(block.value, { body, colors })}</P>;
		case 'HEADING':
			return (
				<Text
					style={[
						body,
						{ fontSize: headingSize[block.level] ?? 16, lineHeight: (headingSize[block.level] ?? 16) * 1.25, fontWeight: '700' },
					]}
				>
					{renderInlines(block.value, { body, colors })}
				</Text>
			);
		case 'UNORDERED_LIST':
			return <List kind='unordered' items={block.value} body={body} colors={colors} />;
		case 'ORDERED_LIST':
			return <List kind='ordered' items={block.value} body={body} colors={colors} />;
		case 'TASKS':
			return <List kind='tasks' items={block.value} body={body} colors={colors} />;
		case 'QUOTE':
			return (
				<View style={{ borderLeftWidth: 3, borderLeftColor: colors.quoteBar, paddingLeft: 8, gap }}>
					{block.value.map((p, i) => (
						<P key={i} body={body}>
							{renderInlines(p.value, { body, colors })}
						</P>
					))}
				</View>
			);
		case 'SPOILER_BLOCK':
			return (
				<View style={{ gap }}>
					{block.value.map((p, i) => (
						<P key={i} body={body}>
							{renderInlines([{ type: 'SPOILER', value: p.value as MessageParser.Spoiler['value'] }], { body, colors })}
						</P>
					))}
				</View>
			);
		case 'CODE':
			return <CodeBlock lines={block.value} body={body} colors={colors} />;
		case 'KATEX':
			return (
				<Text style={[body, { fontFamily: mono, fontSize: 12 }]}>
					{unsupported('katex')}
					{block.value}
				</Text>
			);
		case 'TABLE':
			return <Table table={block.value} body={body} colors={colors} />;
		case 'LINE_BREAK':
			return <View style={{ height: body.lineHeight }} />;
		case 'HORIZONTAL_RULE':
			return <Divider />;
		default: {
			const { fallback, value } = block as { fallback?: unknown; value?: unknown };
			if (Array.isArray(fallback) && source !== undefined) return <P body={body}>{source.slice(fallback[0], fallback[1])}</P>;
			return Array.isArray(value) ? <P body={body}>{renderInlines(value, { body, colors })}</P> : null;
		}
	}
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
const Markup = ({ tokens, source }: MarkupProps) => {
	const theme = useMarkupTheme();
	if (!Array.isArray(tokens)) return null;

	return (
		<MarkupThemeContext.Provider value={theme}>
			{tokens.length === 1 ? (
				<Block block={tokens[0]} source={source} body={theme.body} colors={theme.colors} />
			) : (
				<View style={{ gap }}>
					{tokens.map((block, i) => (
						<Block key={i} block={block} source={source} body={theme.body} colors={theme.colors} />
					))}
				</View>
			)}
		</MarkupThemeContext.Provider>
	);
};

export default memo(Markup);
