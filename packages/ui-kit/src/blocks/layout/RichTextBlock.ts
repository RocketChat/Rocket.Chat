import * as z from 'zod';

import { layoutBlockishShape } from '../LayoutBlockish.js';

export const RichTextStyleSchema = z.object({
	bold: z.boolean().optional(),
	italic: z.boolean().optional(),
	strike: z.boolean().optional(),
	code: z.boolean().optional(),
});

export type RichTextStyle = z.infer<typeof RichTextStyleSchema>;

export const RichTextTextElementSchema = z.object({
	type: z.literal('text'),
	text: z.string(),
	style: RichTextStyleSchema.optional(),
});

export type RichTextTextElement = z.infer<typeof RichTextTextElementSchema>;

export const RichTextLinkElementSchema = z.object({
	type: z.literal('link'),
	url: z.string(),
	text: z.string().optional(),
	style: RichTextStyleSchema.optional(),
});

export type RichTextLinkElement = z.infer<typeof RichTextLinkElementSchema>;

export const RichTextEmojiElementSchema = z.object({
	type: z.literal('emoji'),
	name: z.string(),
	unicode: z.string().optional(),
});

export type RichTextEmojiElement = z.infer<typeof RichTextEmojiElementSchema>;

export const RichTextUserElementSchema = z.object({
	type: z.literal('user'),
	user_id: z.string(),
});

export type RichTextUserElement = z.infer<typeof RichTextUserElementSchema>;

export const RichTextChannelElementSchema = z.object({
	type: z.literal('channel'),
	channel_id: z.string(),
});

export type RichTextChannelElement = z.infer<typeof RichTextChannelElementSchema>;

export const RichTextDateElementSchema = z.object({
	type: z.literal('date'),
	timestamp: z.number(),
	format: z.enum(['t', 'T', 'd', 'D', 'f', 'F', 'R']).optional(),
});

export type RichTextDateElement = z.infer<typeof RichTextDateElementSchema>;

export const RichTextBroadcastElementSchema = z.object({
	type: z.literal('broadcast'),
	range: z.enum(['here', 'channel', 'everyone']),
});

export type RichTextBroadcastElement = z.infer<typeof RichTextBroadcastElementSchema>;

/** A colour swatch with its hex value, as `#RRGGBB` or `#RRGGBBAA`. */
export const RichTextColorElementSchema = z
	.object({
		type: z.literal('color'),
		value: z.string(),
	})
	.describe('A colour swatch with its hex value, as `#RRGGBB` or `#RRGGBBAA`.');

export type RichTextColorElement = z.infer<typeof RichTextColorElementSchema>;

export const RichTextTagColorSchema = z.enum(['gray', 'brown', 'purple', 'indigo', 'blue', 'green', 'yellow', 'orange', 'red']);

export type RichTextTagColor = z.infer<typeof RichTextTagColorSchema>;

/** A short label drawn as a chip. */
export const RichTextTagElementSchema = z
	.object({
		type: z.literal('tag'),
		text: z.string(),
		color: RichTextTagColorSchema.optional(),
		style: RichTextStyleSchema.optional(),
	})
	.describe('A short label drawn as a chip.');

export type RichTextTagElement = z.infer<typeof RichTextTagElementSchema>;

export const RichTextCitationDetailsSchema = z.discriminatedUnion('citation_type', [
	z.object({
		citation_type: z.literal('web'),
		display_name: z.string().optional(),
		title: z.string().optional(),
		snippet: z.string().optional(),
	}),
	z.object({
		citation_type: z.literal('external'),
		app_name: z.string().optional(),
		app_icon_url: z.string().optional(),
	}),
	z.object({
		citation_type: z.literal('message'),
		channel: z.string(),
		message_id: z.string(),
	}),
	z.object({
		citation_type: z.literal('file'),
		descriptor: z.string().optional(),
		file_id: z.string(),
	}),
]);

export type RichTextCitationDetails = z.infer<typeof RichTextCitationDetailsSchema>;

/** A numbered reference to a source, drawn as a link labelled with its `index`. */
export const RichTextCitationElementSchema = z
	.object({
		type: z.literal('citation'),
		url: z.string(),
		text: z.string(),
		index: z.number(),
		details: RichTextCitationDetailsSchema.optional(),
		from_llm: z.boolean().optional(),
	})
	.describe('A numbered reference to a source, drawn as a link labelled with its `index`.');

export type RichTextCitationElement = z.infer<typeof RichTextCitationElementSchema>;

/** A link to a message, by the id of the room that holds it and the id of the message. */
export const RichTextMessageMentionElementSchema = z
	.object({
		type: z.literal('message_mention'),
		channel_id: z.string(),
		message_id: z.string(),
		text: z.string().optional(),
		url: z.string().optional(),
		author_id: z.string().optional(),
		style: RichTextStyleSchema.optional(),
	})
	.describe('A link to a message, by the id of the room that holds it and the id of the message.');

export type RichTextMessageMentionElement = z.infer<typeof RichTextMessageMentionElementSchema>;

export const RichTextAttachmentMentionElementSchema = z.object({
	type: z.literal('attachment_mention'),
	url: z.string(),
	text: z.string().optional(),
	app_id: z.string().optional(),
	icon_url: z.string().optional(),
	style: RichTextStyleSchema.optional(),
});

export type RichTextAttachmentMentionElement = z.infer<typeof RichTextAttachmentMentionElementSchema>;

/** Mentions a team's members; Rocket.Chat has no user groups, so the id is a team id. */
export const RichTextUsergroupElementSchema = z
	.object({
		type: z.literal('usergroup'),
		usergroup_id: z.string(),
		style: RichTextStyleSchema.optional(),
	})
	.describe("Mentions a team's members; Rocket.Chat has no user groups, so the id is a team id.");

export type RichTextUsergroupElement = z.infer<typeof RichTextUsergroupElementSchema>;

/** Mentions a team's main room by team id. */
export const RichTextTeamElementSchema = z
	.object({
		type: z.literal('team'),
		team_id: z.string(),
		style: RichTextStyleSchema.optional(),
	})
	.describe("Mentions a team's main room by team id.");

export type RichTextTeamElement = z.infer<typeof RichTextTeamElementSchema>;

export const RichTextInlineElementSchema = z.discriminatedUnion('type', [
	RichTextTextElementSchema,
	RichTextLinkElementSchema,
	RichTextEmojiElementSchema,
	RichTextUserElementSchema,
	RichTextChannelElementSchema,
	RichTextDateElementSchema,
	RichTextBroadcastElementSchema,
	RichTextColorElementSchema,
	RichTextTagElementSchema,
	RichTextCitationElementSchema,
	RichTextMessageMentionElementSchema,
	RichTextAttachmentMentionElementSchema,
	RichTextUsergroupElementSchema,
	RichTextTeamElementSchema,
]);

export type RichTextInlineElement = z.infer<typeof RichTextInlineElementSchema>;

export const RichTextSectionSchema = z.object({
	type: z.literal('rich_text_section'),
	elements: z.array(RichTextInlineElementSchema),
});

export type RichTextSection = z.infer<typeof RichTextSectionSchema>;

export const RichTextListSchema = z.object({
	type: z.literal('rich_text_list'),
	style: z.enum(['bullet', 'ordered']),
	indent: z.number().optional(),
	elements: z.array(RichTextSectionSchema),
});

export type RichTextList = z.infer<typeof RichTextListSchema>;

export const RichTextQuoteSchema = z.object({
	type: z.literal('rich_text_quote'),
	elements: z.array(RichTextInlineElementSchema),
});

export type RichTextQuote = z.infer<typeof RichTextQuoteSchema>;

export const RichTextPreformattedSchema = z.object({
	type: z.literal('rich_text_preformatted'),
	elements: z.array(RichTextInlineElementSchema),
});

export type RichTextPreformatted = z.infer<typeof RichTextPreformattedSchema>;

export const RichTextContainerSchema = z.discriminatedUnion('type', [
	RichTextSectionSchema,
	RichTextListSchema,
	RichTextQuoteSchema,
	RichTextPreformattedSchema,
]);

export type RichTextContainer = z.infer<typeof RichTextContainerSchema>;

/** Structured rich text: sections, lists, quotes and code, with mentions given by id. */
export const RichTextBlockSchema = z
	.object({
		type: z.literal('rich_text'),
		elements: z.array(RichTextContainerSchema),
		...layoutBlockishShape,
	})
	.describe('Structured rich text: sections, lists, quotes and code, with mentions given by id.');

export type RichTextBlock = z.infer<typeof RichTextBlockSchema>;
