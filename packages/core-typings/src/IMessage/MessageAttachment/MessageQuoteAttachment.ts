import type { Root } from '@rocket.chat/message-parser';
import * as z from 'zod';

import { MessageAttachmentSchema, type MessageAttachment } from './MessageAttachment';
import { MessageAttachmentBaseSchema } from './MessageAttachmentBase';

const MessageQuoteAttachmentShape = z.object({
	...MessageAttachmentBaseSchema.shape,
	author_name: z.string(),
	author_link: z.string().optional(),
	author_icon: z.string(),
	message_link: z.string(),
	text: z.string(),
	md: z.custom<Root>().optional(),
});

export type MessageQuoteAttachment = z.infer<typeof MessageQuoteAttachmentShape> & {
	attachments?: Array<MessageAttachment>; // TODO this is causing issues to define a model, see @ts-expect-error at apps/meteor/app/api/server/v1/channels.ts:274
};

export const MessageQuoteAttachmentSchema: z.ZodType<MessageQuoteAttachment> = z.object({
	...MessageQuoteAttachmentShape.shape,
	get attachments() {
		return z.array(MessageAttachmentSchema).optional();
	},
});

export const isQuoteAttachment = (attachment: MessageAttachment): attachment is MessageQuoteAttachment =>
	'message_link' in attachment && attachment.message_link !== undefined;
