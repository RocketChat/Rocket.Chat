import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { TimestampSchema } from './utils.js';

export const IInviteSchema = IRocketChatRecordSchema.extend({
	days: z.number(),
	maxUses: z.number(),
	rid: z.string(),
	userId: z.string(),
	createdAt: TimestampSchema,
	expires: TimestampSchema.nullable(),
	uses: z.number(),
	url: z.string(),
});

export type IInvite = z.infer<typeof IInviteSchema>;
