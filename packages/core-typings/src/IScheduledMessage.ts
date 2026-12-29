import * as z from 'zod';

import { EncryptedContentSchema, IMessageSchema } from './IMessage/IMessage';
import { IRocketChatRecordSchema } from './IRocketChatRecord';
import { TimestampSchema } from './utils';

export const IScheduledMessageSchema = IRocketChatRecordSchema.extend({
	rid: z.string(),
	tmid: z.string().optional(),
	tshow: z.boolean().optional(),
	u: z.object({ _id: z.string() }),
	msg: z.string(),
	t: z.literal('e2e').optional(),
	content: EncryptedContentSchema.optional(),
	e2eMentions: IMessageSchema.shape.e2eMentions,
	files: z
		.array(z.object({ _id: z.string(), name: z.string(), type: z.string().optional(), description: z.string().optional() }))
		.optional(),
	scheduledAt: TimestampSchema,
	status: z.enum(['pending', 'sending', 'failed']),
	claimedAt: TimestampSchema.optional(),
	error: z.string().optional(),
});

export type IScheduledMessage = z.infer<typeof IScheduledMessageSchema>;

export type ScheduledMessageEditableFields = Partial<Pick<IScheduledMessage, 'msg' | 'scheduledAt' | 'files' | 'content' | 'e2eMentions'>>;
