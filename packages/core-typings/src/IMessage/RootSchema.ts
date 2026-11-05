import type * as MP from '@rocket.chat/message-parser';
import * as z from 'zod';

import { keyMayBeMissing } from '../utils.js';

export const PlainSchema = z.object({ type: z.literal('PLAIN_TEXT'), value: z.string() }) satisfies z.ZodType<MP.Plain>;

export const FallbackSchema = z.union([z.tuple([z.number(), z.number()]), PlainSchema]).optional();

export const ChannelMentionSchema = z.object({
	type: z.literal('MENTION_CHANNEL'),
	value: PlainSchema,
}) satisfies z.ZodType<MP.ChannelMention>;

export const UserMentionSchema = z.object({ type: z.literal('MENTION_USER'), value: PlainSchema }) satisfies z.ZodType<MP.UserMention>;

export const InlineCodeSchema = z.object({ type: z.literal('INLINE_CODE'), value: PlainSchema }) satisfies z.ZodType<MP.InlineCode>;

export const EmojiSchema = z.union([
	z.object({ type: z.literal('EMOJI'), value: PlainSchema, shortCode: z.string() }),
	z.object({ type: z.literal('EMOJI'), value: keyMayBeMissing(z.undefined()), unicode: z.string() }),
]) satisfies z.ZodType<MP.Emoji>;

export const ColorSchema = z.object({
	type: z.literal('COLOR'),
	value: z.object({ r: z.number(), g: z.number(), b: z.number(), a: z.number() }),
}) satisfies z.ZodType<MP.Color>;

export const TimestampSchema = z.object({
	type: z.literal('TIMESTAMP'),
	value: z.object({ timestamp: z.string(), format: z.enum(['t', 'T', 'd', 'D', 'f', 'F', 'R']) }),
	fallback: FallbackSchema,
}) satisfies z.ZodType<MP.Timestamp>;

export const InlineKaTeXSchema = z.object({ type: z.literal('INLINE_KATEX'), value: z.string() }) satisfies z.ZodType<MP.InlineKaTeX>;

export const BoldSchema: z.ZodType<MP.Bold> = z.object({
	type: z.literal('BOLD'),
	get value() {
		return z.array(
			z.union([
				ItalicSchema,
				StrikeSchema,
				PlainSchema,
				ChannelMentionSchema,
				LinkSchema,
				EmojiSchema,
				UserMentionSchema,
				InlineCodeSchema,
			]),
		);
	},
});

export const ItalicSchema: z.ZodType<MP.Italic> = z.object({
	type: z.literal('ITALIC'),
	get value() {
		return z.array(
			z.union([StrikeSchema, BoldSchema, PlainSchema, ChannelMentionSchema, LinkSchema, EmojiSchema, UserMentionSchema, InlineCodeSchema]),
		);
	},
});

export const StrikeSchema: z.ZodType<MP.Strike> = z.object({
	type: z.literal('STRIKE'),
	get value() {
		return z.array(
			z.union([
				ItalicSchema,
				BoldSchema,
				PlainSchema,
				ChannelMentionSchema,
				LinkSchema,
				EmojiSchema,
				UserMentionSchema,
				InlineCodeSchema,
				TimestampSchema,
			]),
		);
	},
});

export const MarkupSchema = z.union([
	ItalicSchema,
	StrikeSchema,
	BoldSchema,
	PlainSchema,
	ChannelMentionSchema,
]) satisfies z.ZodType<MP.Markup>;

export const LinkSchema: z.ZodType<MP.Link> = z.object({
	type: z.literal('LINK'),
	value: z.object({ src: PlainSchema, label: z.union([MarkupSchema, z.array(MarkupSchema)]) }),
});

export const MarkdownImageSchema = z.object({
	type: z.literal('IMAGE'),
	value: z.object({ src: PlainSchema, label: MarkupSchema }),
}) satisfies z.ZodType<MP.Image>;

export const SpoilerSchema = z.object({
	type: z.literal('SPOILER'),
	value: z.array(
		z.union([
			LinkSchema,
			EmojiSchema,
			UserMentionSchema,
			ChannelMentionSchema,
			InlineCodeSchema,
			ItalicSchema,
			BoldSchema,
			StrikeSchema,
			TimestampSchema,
			ColorSchema,
			MarkdownImageSchema,
			InlineKaTeXSchema,
			PlainSchema,
		]),
	),
}) satisfies z.ZodType<MP.Spoiler>;

export const InlinesSchema = z.union([
	TimestampSchema,
	BoldSchema,
	SpoilerSchema,
	PlainSchema,
	ItalicSchema,
	StrikeSchema,
	InlineCodeSchema,
	MarkdownImageSchema,
	LinkSchema,
	UserMentionSchema,
	ChannelMentionSchema,
	EmojiSchema,
	ColorSchema,
	InlineKaTeXSchema,
]) satisfies z.ZodType<MP.Inlines>;

export const ParagraphSchema = z.object({ type: z.literal('PARAGRAPH'), value: z.array(InlinesSchema) }) satisfies z.ZodType<MP.Paragraph>;

export const CodeSchema = z.object({
	type: z.literal('CODE'),
	language: keyMayBeMissing(z.union([z.string(), z.undefined()])),
	value: z.array(z.object({ type: z.literal('CODE_LINE'), value: PlainSchema })),
}) satisfies z.ZodType<MP.Code>;

export const HeadingSchema = z.object({
	type: z.literal('HEADING'),
	level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
	value: z.array(InlinesSchema),
}) satisfies z.ZodType<MP.Heading>;

export const QuoteSchema = z.object({ type: z.literal('QUOTE'), value: z.array(ParagraphSchema) }) satisfies z.ZodType<MP.Quote>;

export const SpoilerBlockSchema = z.object({
	type: z.literal('SPOILER_BLOCK'),
	value: z.array(ParagraphSchema),
}) satisfies z.ZodType<MP.SpoilerBlock>;

export const ListItemSchema: z.ZodType<MP.ListItem> = z.object({
	type: z.literal('LIST_ITEM'),
	value: z.array(InlinesSchema),
	number: z.number().optional(),
	get nested() {
		return z.array(NestedListSchema).optional();
	},
});

export const TaskSchema: z.ZodType<MP.Task> = z.object({
	type: z.literal('TASK'),
	status: z.boolean(),
	value: z.array(InlinesSchema),
	get nested() {
		return z.array(NestedListSchema).optional();
	},
});

export const OrderedListSchema = z.object({
	type: z.literal('ORDERED_LIST'),
	value: z.array(ListItemSchema),
}) satisfies z.ZodType<MP.OrderedList>;

export const UnorderedListSchema = z.object({
	type: z.literal('UNORDERED_LIST'),
	value: z.array(ListItemSchema),
}) satisfies z.ZodType<MP.UnorderedList>;

export const TasksSchema = z.object({ type: z.literal('TASKS'), value: z.array(TaskSchema) }) satisfies z.ZodType<MP.Tasks>;

export const NestedListSchema: z.ZodType<MP.NestedList> = z.union([OrderedListSchema, UnorderedListSchema, TasksSchema]);

export const MarkdownTableCellSchema = z.object({
	type: z.literal('TABLE_CELL'),
	align: z.enum(['left', 'center', 'right']).nullish(),
	value: z.array(InlinesSchema),
}) satisfies z.ZodType<MP.TableCell>;

export const TableSchema = z.object({
	type: z.literal('TABLE'),
	value: z.object({
		header: z.array(MarkdownTableCellSchema),
		rows: z.array(z.object({ type: z.literal('TABLE_ROW'), value: z.array(MarkdownTableCellSchema) })),
	}),
	fallback: FallbackSchema,
}) satisfies z.ZodType<MP.Table>;

export const BlocksSchema = z.union([
	CodeSchema,
	HeadingSchema,
	QuoteSchema,
	SpoilerBlockSchema,
	ListItemSchema,
	TasksSchema,
	OrderedListSchema,
	UnorderedListSchema,
	z.object({ type: z.literal('LINE_BREAK'), value: keyMayBeMissing(z.undefined()) }),
	z.object({ type: z.literal('KATEX'), value: z.string() }),
	z.object({ type: z.literal('HORIZONTAL_RULE'), value: keyMayBeMissing(z.undefined()), fallback: FallbackSchema }),
	TableSchema,
]) satisfies z.ZodType<MP.Blocks>;

export const BigEmojiSchema = z.object({
	type: z.literal('BIG_EMOJI'),
	value: z.union([z.tuple([EmojiSchema]), z.tuple([EmojiSchema, EmojiSchema]), z.tuple([EmojiSchema, EmojiSchema, EmojiSchema])]),
}) satisfies z.ZodType<MP.BigEmoji>;

/** A message's text parsed by `@rocket.chat/message-parser`. */
export const RootSchema = z.union([
	z.array(z.union([ParagraphSchema, BlocksSchema])),
	z.tuple([BigEmojiSchema]),
]) satisfies z.ZodType<MP.Root>;
