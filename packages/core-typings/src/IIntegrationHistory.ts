import * as z from 'zod';

import { OutgoingIntegrationEventSchema } from './IIntegration.js';
import { IMessageSchema } from './IMessage/index.js';
import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { TimestampSchema } from './utils.js';

const IntegrationHistorySentMessageSchema = z.object({ channel: z.string(), message: IMessageSchema.partial() });

export const IIntegrationHistorySchema = IRocketChatRecordSchema.extend({
	type: z.string(),
	step: z.string(),
	integration: z.object({
		_id: z.string(),
	}),
	event: OutgoingIntegrationEventSchema,
	_createdAt: TimestampSchema,
	data: z
		.object({
			user: z.any().optional(),
			room: z.any().optional(),
			owner: z.any().optional(),
			message_id: z.string().optional(),
			channel_id: z.string().optional(),
			user_id: z.string().optional(),
		})
		.optional(),
	ranPrepareScript: z.boolean(),
	finished: z.boolean(),

	triggerWord: z.string().optional(),
	prepareSentMessage: z.array(IntegrationHistorySentMessageSchema).optional(),
	processSentMessage: z.array(IntegrationHistorySentMessageSchema).optional(),
	url: z.string().optional(),
	httpCallData: z.record(z.string(), z.any()).optional(),
	httpError: z.any().optional(),
	httpResult: z.string().optional(),
	error: z.any().optional(),
	errorStack: z.any().optional(),
});

export type IIntegrationHistory = z.infer<typeof IIntegrationHistorySchema>;
