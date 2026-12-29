import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord';

export const DEFAULT_SLA_CONFIG = {
	ESTIMATED_WAITING_TIME_QUEUE: 9999999,
};

export const IOmnichannelServiceLevelAgreementsSchema = IRocketChatRecordSchema.extend({
	name: z.string(),
	description: z.string().optional(),
	dueTimeInMinutes: z.number(),
});

export type IOmnichannelServiceLevelAgreements = z.infer<typeof IOmnichannelServiceLevelAgreementsSchema>;
