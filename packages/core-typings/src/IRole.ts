import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';

export const IRoleSchema = IRocketChatRecordSchema.extend({
	description: z.string(),
	mandatory2fa: z.boolean().optional(),
	name: z.string(),
	protected: z.boolean(),
	scope: z.enum(['Users', 'Subscriptions']),
});

export type IRole = z.infer<typeof IRoleSchema>;
