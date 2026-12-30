import * as z from 'zod';

import { JsonWebKeySchema, TimestampSchema } from '../../utils.js';
import { RootSchema } from '../RootSchema.js';

export const MessageAttachmentBaseSchema = z.object({
	id: z.string().optional(),
	title: z.string().optional(),
	ts: TimestampSchema.optional(),
	collapsed: z.boolean().optional(),
	/** description isn't being used on client for non-image attachments, we're keeping it for backward compatibility */
	description: z
		.string()
		.optional()
		.describe("description isn't being used on client for non-image attachments, we're keeping it for backward compatibility"),
	descriptionMd: RootSchema.optional(),
	text: z.string().optional(),
	md: RootSchema.optional(),
	size: z.number().optional(),
	format: z.string().optional(),
	title_link: z.string().optional(),
	title_link_download: z.boolean().optional(),
	encryption: z
		.object({
			iv: z.string(),
			key: JsonWebKeySchema,
		})
		.optional(),
	hashes: z
		.object({
			sha256: z.string(),
		})
		.optional(),
});

export type MessageAttachmentBase = z.infer<typeof MessageAttachmentBaseSchema>;

export type EncryptedMessageAttachment = MessageAttachmentBase & {
	encryption: Required<MessageAttachmentBase>['encryption'];
};

export const isEncryptedMessageAttachment = (attachment: MessageAttachmentBase): attachment is EncryptedMessageAttachment => {
	return attachment?.encryption !== undefined && typeof attachment.encryption === 'object';
};
