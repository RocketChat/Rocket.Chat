import type { Code, CodeLine, Color, KaTeX, Plain, SourceRange, Types } from '@rocket.chat/message-parser' with {
	'resolution-mode': 'import',
};

export type { CodeLine, Plain };

type WithInlines<K extends keyof Types> = { type: K; value: Inline[] };

export type Emoji = Extract<Types['EMOJI'], { shortCode: string }> | { type: 'EMOJI'; unicode: string; value?: null };

export type Inline =
	| Types['PLAIN_TEXT' | 'IMAGE' | 'INLINE_CODE' | 'MENTION_USER' | 'MENTION_CHANNEL' | 'INLINE_KATEX']
	| WithInlines<'BOLD' | 'ITALIC' | 'STRIKE' | 'SPOILER'>
	| { type: 'LINK'; value: { src: Plain; label: Inline[] } }
	| (Color & { raw: string })
	| { type: 'TIMESTAMP'; value: { timestamp: string; format: string }; fallback: SourceRange }
	| Emoji;

export type ListItem = WithInlines<'LIST_ITEM'> & { number?: number; nested?: List[] };
export type List = { type: 'ORDERED_LIST' | 'UNORDERED_LIST'; value: ListItem[] };
export type Task = WithInlines<'TASK'> & { status: boolean };

export type Block =
	| WithInlines<'PARAGRAPH' | 'BIG_EMOJI'>
	| List
	| { type: 'QUOTE' | 'SPOILER_BLOCK'; value: WithInlines<'PARAGRAPH'>[] }
	| (WithInlines<'HEADING'> & { level: number })
	| (Omit<Code, 'language'> & { language: Code['language'] | null })
	| { type: 'TASKS'; value: Task[] }
	| KaTeX
	| { type: 'LINE_BREAK' | 'HORIZONTAL_RULE'; value?: null };
