import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { TimestampSchema } from './utils.js';

export const IEmailInboxSchema = IRocketChatRecordSchema.extend({
	active: z.boolean(),
	name: z.string(),
	email: z.string(),
	description: z.string().optional(),
	senderInfo: z.string().optional(),
	department: z.string().optional(),
	smtp: z.object({
		server: z.string(),
		port: z.number(),
		username: z.string(),
		password: z.string(),
		secure: z.boolean(),
	}),
	imap: z.object({
		server: z.string(),
		port: z.number(),
		username: z.string(),
		password: z.string(),
		secure: z.boolean(),
		maxRetries: z.number(),
	}),
	_createdAt: TimestampSchema,
	_createdBy: z
		.object({
			_id: z.string(),
			username: z.string().optional(),
		})
		.nullable(),
});

export type IEmailInbox = z.infer<typeof IEmailInboxSchema>;

export type IEmailInboxPayload = Omit<IEmailInbox, '_createdAt' | '_createdBy' | '_updatedAt'>;
