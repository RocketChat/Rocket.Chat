import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';

export enum LivechatPriorityWeight {
	LOWEST = 5,
	LOW = 4,
	MEDIUM = 3,
	HIGH = 2,
	HIGHEST = 1,
	NOT_SPECIFIED = 99,
}

export const ILivechatPrioritySchema = IRocketChatRecordSchema.extend({
	name: z.string().optional(),
	i18n: z.string(),
	sortItem: z.enum(LivechatPriorityWeight),

	// Whether the priority has been modified by the user or not
	dirty: z.boolean(),
});

export type ILivechatPriority = z.infer<typeof ILivechatPrioritySchema>;
