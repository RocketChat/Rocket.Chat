import type { Root, Inlines, Blocks, Paragraph, BigEmoji, Emoji, ListItem, Task, NestedList } from './definitions.js';

type Node = Inlines | Blocks | Paragraph | BigEmoji;

const emojiText = (node: Emoji): string => {
	if ('unicode' in node && node.unicode) {
		return node.unicode;
	}
	if ('shortCode' in node) {
		return node.value.value !== node.shortCode ? node.value.value : `:${node.shortCode}:`;
	}
	return '';
};

// A fixed mask so a preview reveals neither the spoiler nor its length
const SPOILER_MASK = '||…||';

const hexByte = (value: number): string => value.toString(16).padStart(2, '0');

const inlines = (nodes: readonly Node[], sep = ''): string => nodes.map(nodeToText).filter(Boolean).join(sep);

const listItems = (items: readonly (ListItem | Task)[]): string =>
	items
		.map((item) => {
			const text = inlines(item.value);
			const nested = item.nested ? item.nested.map(nestedToText).filter(Boolean).join('\n') : '';
			return nested ? `${text}\n${nested}` : text;
		})
		.filter(Boolean)
		.join('\n');

const nestedToText = (node: NestedList): string => {
	switch (node.type) {
		case 'ORDERED_LIST':
		case 'UNORDERED_LIST':
			return listItems(node.value);
		case 'TASKS':
			return listItems(node.value);
	}
};

function nodeToText(node: Node): string {
	switch (node.type) {
		case 'PLAIN_TEXT':
			return node.value;
		case 'LINE_BREAK':
		case 'HORIZONTAL_RULE':
			return '';
		case 'BOLD':
		case 'ITALIC':
		case 'STRIKE':
			return inlines(node.value);
		case 'SPOILER':
			return SPOILER_MASK;
		case 'PARAGRAPH':
			return inlines(node.value);
		case 'HEADING':
			return inlines(node.value);
		case 'QUOTE':
			return node.value.map((p) => inlines(p.value)).join('\n');
		case 'SPOILER_BLOCK':
			return SPOILER_MASK;
		case 'INLINE_CODE':
			return node.value.value;
		case 'MENTION_USER':
			return `@${node.value.value}`;
		case 'MENTION_CHANNEL':
			return `#${node.value.value}`;
		case 'CODE':
			return node.value.map((line) => line.value.value).join('\n');
		case 'LINK':
			return Array.isArray(node.value.label) ? inlines(node.value.label) : nodeToText(node.value.label);
		case 'IMAGE':
			return nodeToText(node.value.label);
		case 'EMOJI':
			return emojiText(node);
		case 'BIG_EMOJI':
			return node.value.map(emojiText).join('');
		case 'COLOR': {
			const { r, g, b, a } = node.value;
			return `color:#${hexByte(r)}${hexByte(g)}${hexByte(b)}${a === 255 ? '' : hexByte(a)}`;
		}
		case 'KATEX':
		case 'INLINE_KATEX':
			return node.value;
		case 'TIMESTAMP':
			return node.value.timestamp;
		case 'ORDERED_LIST':
		case 'UNORDERED_LIST':
			return listItems(node.value);
		case 'LIST_ITEM':
			return listItems([node]);
		case 'TASKS':
			return listItems(node.value);
		case 'TABLE': {
			const header = node.value.header.map((cell) => inlines(cell.value)).join('\t');
			const rows = node.value.rows.map((row) => row.value.map((cell) => inlines(cell.value)).join('\t'));
			return [header, ...rows].join('\n');
		}
	}
}

export const toPlainText = (root: Root): string =>
	root
		.map((node) => nodeToText(node))
		.join('\n')
		.trim();
