import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord.js';
import { TimestampSchema } from './utils.js';

export const CallHistoryItemStateSchema = z.enum([
	/** One of the users ended the call */
	'ended',
	/** Call was not answered */
	'not-answered',
	/** The call could not be established */
	'failed',
	/** The call was established, but it ended due to an error */
	'error',
	/** The call ended due to a transfer */
	'transferred',
	/** An app refused the call before anyone's device rang */
	'prevented',
]);

export type CallHistoryItemState = z.infer<typeof CallHistoryItemStateSchema>;

const ICallHistoryItemSchema = IRocketChatRecordSchema.extend({
	uid: z.string(),
	ts: TimestampSchema,

	callId: z.string(),

	direction: z.enum(['inbound', 'outbound']),
	state: CallHistoryItemStateSchema,
});

const IMediaCallHistoryItemSchema = ICallHistoryItemSchema.extend({
	type: z.literal('media-call'),
	external: z.boolean(),

	/* The call's duration, in seconds */
	duration: z.number(),
	endedAt: TimestampSchema,
});

export const IInternalMediaCallHistoryItemSchema = IMediaCallHistoryItemSchema.extend({
	external: z.literal(false),
	contactId: z.string(),
	contactName: z.string().optional(),
	contactUsername: z.string().optional(),

	rid: z.string().optional(),
	messageId: z.string().optional(), // Id of the message that was sent after the call ended
});

export type IInternalMediaCallHistoryItem = z.infer<typeof IInternalMediaCallHistoryItemSchema>;

export const IExternalMediaCallHistoryItemSchema = IMediaCallHistoryItemSchema.extend({
	external: z.literal(true),

	contactExtension: z.string(),

	externalContactId: z.string().optional(),
	externalContactName: z.string().optional(),
});

export type IExternalMediaCallHistoryItem = z.infer<typeof IExternalMediaCallHistoryItemSchema>;

export const CallHistoryItemSchema = z.discriminatedUnion('external', [
	IInternalMediaCallHistoryItemSchema,
	IExternalMediaCallHistoryItemSchema,
]);

export type CallHistoryItem = IInternalMediaCallHistoryItem | IExternalMediaCallHistoryItem;
