import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { IUserSchema } from './IUser.js';
import { TimestampSchema } from './utils.js';

export const IReadReceiptSchema = IRocketChatRecordSchema.extend({
	token: z.string().optional(),
	messageId: z.string(),
	roomId: z.string(),
	userId: z.string(),
	ts: TimestampSchema,
});

export type IReadReceipt = z.infer<typeof IReadReceiptSchema>;

export const IReadReceiptWithUserSchema = IReadReceiptSchema.extend({
	user: IUserSchema.pick({ _id: true, name: true, username: true }).optional(),
});

export type IReadReceiptWithUser = z.infer<typeof IReadReceiptWithUserSchema>;
