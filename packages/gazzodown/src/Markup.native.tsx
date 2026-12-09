import { Divider } from '@rocket.chat/fuselage';
import type * as MessageParser from '@rocket.chat/message-parser';
import { memo, type ReactNode } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Emoji } from './native/Emoji';
import { renderInlines, unsupported } from './native/InlineElements';
import { body, colors, headingSize, mono } from './native/theme';

export type MarkupProps = {
	tokens: MessageParser.Root;
	source?: string;
};

const gap = 4;

const P = ({ children }: { children: ReactNode }) => <Text style={body}>{children}</Text>;

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function CodeBlock({ lines }: { lines: MessageParser.CodeLine[] }) {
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
function List({ kind, items }: { kind: 'ordered' | 'unordered' | 'tasks'; items: ReadonlyArray<ListEntry> }) {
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
							<Text style={[body, { flex: 1 }]}>{renderInlines(item.value)}</Text>
						</View>
						{item.nested?.length ? (
							<View style={{ paddingLeft: 20 }}>
								{item.nested.map((n, j) => (
									<NestedList key={j} list={n} />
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
function NestedList({ list }: { list: MessageParser.NestedList }) {
	if (list.type === 'ORDERED_LIST') return <List kind='ordered' items={list.value} />;
	if (list.type === 'UNORDERED_LIST') return <List kind='unordered' items={list.value} />;
	return <List kind='tasks' items={list.value} />;
}

const alignMap = { left: 'flex-start', center: 'center', right: 'flex-end' } as const;

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function TableRow({ cells, header }: { cells: MessageParser.TableCell[]; header?: boolean }) {
	return (
		<View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.codeBorder }}>
			{cells.map((cell, i) => (
				<View key={i} style={{ flex: 1, padding: 6, alignItems: alignMap[cell.align ?? 'left'] }}>
					<Text style={[body, { fontSize: 13 }, header && { fontWeight: '700' }]}>{renderInlines(cell.value)}</Text>
				</View>
			))}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function Table({ table }: { table: MessageParser.Table['value'] }) {
	return (
		<ScrollView horizontal showsHorizontalScrollIndicator={false}>
			<View style={{ borderWidth: 1, borderColor: colors.codeBorder, borderRadius: 4, minWidth: '100%' }}>
				<TableRow cells={table.header} header />
				{table.rows.map((row, i) => (
					<TableRow key={i} cells={row.value} />
				))}
			</View>
		</ScrollView>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function Block({ block, source }: { block: MessageParser.Root[number]; source?: string }) {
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
			return <P>{renderInlines(block.value)}</P>;
		case 'HEADING':
			return (
				<Text
					style={[
						body,
						{ fontSize: headingSize[block.level] ?? 16, lineHeight: (headingSize[block.level] ?? 16) * 1.25, fontWeight: '700' },
					]}
				>
					{renderInlines(block.value)}
				</Text>
			);
		case 'UNORDERED_LIST':
			return <List kind='unordered' items={block.value} />;
		case 'ORDERED_LIST':
			return <List kind='ordered' items={block.value} />;
		case 'TASKS':
			return <List kind='tasks' items={block.value} />;
		case 'QUOTE':
			return (
				<View style={{ borderLeftWidth: 3, borderLeftColor: colors.quoteBar, paddingLeft: 8, gap }}>
					{block.value.map((p, i) => (
						<P key={i}>{renderInlines(p.value)}</P>
					))}
				</View>
			);
		case 'SPOILER_BLOCK':
			return (
				<View style={{ gap }}>
					{block.value.map((p, i) => (
						<P key={i}>{renderInlines([{ type: 'SPOILER', value: p.value as MessageParser.Spoiler['value'] }])}</P>
					))}
				</View>
			);
		case 'CODE':
			return <CodeBlock lines={block.value} />;
		case 'KATEX':
			return (
				<Text style={[body, { fontFamily: mono, fontSize: 12 }]}>
					{unsupported('katex')}
					{block.value}
				</Text>
			);
		case 'TABLE':
			return <Table table={block.value} />;
		case 'LINE_BREAK':
			return <View style={{ height: body.lineHeight }} />;
		case 'HORIZONTAL_RULE':
			return <Divider />;
		default: {
			const { fallback, value } = block as { fallback?: unknown; value?: unknown };
			if (Array.isArray(fallback) && source !== undefined) return <P>{source.slice(fallback[0], fallback[1])}</P>;
			return Array.isArray(value) ? <P>{renderInlines(value)}</P> : null;
		}
	}
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
const Markup = ({ tokens, source }: MarkupProps) => {
	if (!Array.isArray(tokens)) return null;
	if (tokens.length === 1) return <Block block={tokens[0]} source={source} />;
	return (
		<View style={{ gap }}>
			{tokens.map((block, i) => (
				<Block key={i} block={block} source={source} />
			))}
		</View>
	);
};

export default memo(Markup);
