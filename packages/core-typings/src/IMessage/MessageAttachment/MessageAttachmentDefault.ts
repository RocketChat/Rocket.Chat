import * as z from 'zod';

import { RootSchema } from '../RootSchema.js';
import { MessageAttachmentSchema, type MessageAttachment } from './MessageAttachment.js';
import { MessageAttachmentBaseSchema } from './MessageAttachmentBase.js';

export const MarkdownFieldsSchema = z.enum(['text', 'pretext', 'fields']);

export type MarkdownFields = z.infer<typeof MarkdownFieldsSchema>;

const MessageAttachmentDefaultShape = z.object({
	...MessageAttachmentBaseSchema.shape,
	author_icon: z.string().optional(),
	author_link: z.string().optional(),
	author_name: z.string().optional(),

	fields: z
		.array(
			z.object({
				short: z.boolean().optional(),
				title: z.string(),
				value: z.union([z.string(), z.number(), z.boolean()]),
			}),
		)
		.optional(),

	// footer
	// footer_icon

	image_url: z.string().optional(),
	/** Accessibility alternative text for the image. Kept separate from `description` so it is not rendered as a visible caption. */
	image_alt: z
		.string()
		.optional()
		.describe('Accessibility alternative text for the image. Kept separate from `description` so it is not rendered as a visible caption.'),
	image_dimensions: z
		.object({
			width: z.number(),
			height: z.number(),
		})
		.optional(),

	mrkdwn_in: z.array(MarkdownFieldsSchema).optional(),
	pretext: z.string().optional(),
	text: z.string().optional(),
	md: RootSchema.optional(),

	thumb_url: z.string().optional(),

	color: z.string().optional(),

	/** Encrypted content from e2e messages, preserved in pin attachments */
	content: z
		.custom<object>((value) => typeof value === 'object' && value !== null)
		.meta({ type: 'object' })
		.optional()
		.describe('Encrypted content from e2e messages, preserved in pin attachments'), // TODO: check if MessageAttachmentDefault[content] is a valid type it does not seem to be used anywhere
});

export type MessageAttachmentDefault = z.infer<typeof MessageAttachmentDefaultShape> & {
	attachments?: MessageAttachment[];
};

export const MessageAttachmentDefaultSchema: z.ZodType<MessageAttachmentDefault> = z.strictObject({
	...MessageAttachmentDefaultShape.shape,
	get attachments() {
		return z.array(MessageAttachmentSchema).optional();
	},
});
