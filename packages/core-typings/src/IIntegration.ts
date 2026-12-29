import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord';
import { IUserSchema } from './IUser';
import { TimestampSchema } from './utils';

export const IntegrationScriptEngineSchema = z.enum(['isolated-vm']);

export type IntegrationScriptEngine = z.infer<typeof IntegrationScriptEngineSchema>;

const IntegrationCreatedBySchema = IUserSchema.pick({ username: true, _id: true }).nullable();

const IntegrationScriptErrorSchema = z.object({
	name: z.string(),
	message: z.string(),
	stack: z.string().optional(),
});

export const IIncomingIntegrationSchema = IRocketChatRecordSchema.extend({
	type: z.literal('webhook-incoming'),
	_createdBy: IntegrationCreatedBySchema,
	_createdAt: TimestampSchema,
	_updatedBy: IntegrationCreatedBySchema.optional(),
	userId: z.string(),
	username: z.string(),
	channel: z.array(z.string()),

	token: z.string().optional(),
	scriptEnabled: z.boolean(),
	script: z.string().optional(),
	scriptCompiled: z.string().optional(),
	scriptError: IntegrationScriptErrorSchema.optional(),
	/**
	 * When `true`, the integration script is stored as-is without Babel
	 * transpilation — matching the 9.0.0 default where Babel is removed
	 * entirely. Defaults to `false` (transpile with Babel for backwards
	 * compatibility). Deprecated field — removed in 9.0.0 together with
	 * the Babel transpilation path.
	 */
	skipTranspile: z
		.boolean()
		.optional()
		.describe(
			'When `true`, the integration script is stored as-is without Babel\ntranspilation — matching the 9.0.0 default where Babel is removed\nentirely. Defaults to `false` (transpile with Babel for backwards\ncompatibility). Deprecated field — removed in 9.0.0 together with\nthe Babel transpilation path.',
		),

	name: z.string(),
	enabled: z.boolean(),

	overrideDestinationChannelEnabled: z.boolean().optional(),
	alias: z.string().optional(),
	avatar: z.string().optional(),
	emoji: z.string().optional(),

	scriptEngine: IntegrationScriptEngineSchema.optional(),
});

export type IIncomingIntegration = z.infer<typeof IIncomingIntegrationSchema>;

export const OutgoingIntegrationEventSchema = z.enum([
	'sendMessage',
	'fileUploaded',
	'roomArchived',
	'roomCreated',
	'roomJoined',
	'roomLeft',
	'userCreated',
]);

export type OutgoingIntegrationEvent = z.infer<typeof OutgoingIntegrationEventSchema>;

export const IOutgoingIntegrationSchema = IRocketChatRecordSchema.extend({
	type: z.literal('webhook-outgoing'),
	_createdBy: IntegrationCreatedBySchema,
	_createdAt: TimestampSchema,
	_updatedBy: IntegrationCreatedBySchema.optional(),
	userId: z.string(),
	username: z.string(),
	channel: z.array(z.string()),

	event: OutgoingIntegrationEventSchema,
	targetRoom: z.string().optional(),
	urls: z.array(z.string()).optional(),
	triggerWords: z.array(z.string()).optional(),
	triggerWordAnywhere: z.boolean().optional(),
	token: z.string().optional(),

	scriptEnabled: z.boolean(),
	script: z.string().optional(),
	scriptCompiled: z.string().optional(),
	scriptError: IntegrationScriptErrorSchema.optional(),
	/**
	 * When `true`, the integration script is stored as-is without Babel
	 * transpilation — matching the 9.0.0 default where Babel is removed
	 * entirely. Defaults to `false` (transpile with Babel for backwards
	 * compatibility). Deprecated field — removed in 9.0.0 together with
	 * the Babel transpilation path.
	 */
	skipTranspile: z
		.boolean()
		.optional()
		.describe(
			'When `true`, the integration script is stored as-is without Babel\ntranspilation — matching the 9.0.0 default where Babel is removed\nentirely. Defaults to `false` (transpile with Babel for backwards\ncompatibility). Deprecated field — removed in 9.0.0 together with\nthe Babel transpilation path.',
		),
	runOnEdits: z.boolean().optional(),

	retryFailedCalls: z.boolean().optional(),
	retryCount: z.number().optional(),
	retryDelay: z.string().optional(),
	impersonateUser: z.boolean().optional(),

	name: z.string(),
	enabled: z.boolean(),

	alias: z.string().optional(),
	avatar: z.string().optional(),
	emoji: z.string().optional(),

	scriptEngine: IntegrationScriptEngineSchema.optional(),
});

export type IOutgoingIntegration = z.infer<typeof IOutgoingIntegrationSchema>;

export const IIntegrationSchema = z.discriminatedUnion('type', [IIncomingIntegrationSchema, IOutgoingIntegrationSchema]);

export type IIntegration = IIncomingIntegration | IOutgoingIntegration;

export type INewIncomingIntegration = Omit<
	IIncomingIntegration,
	'channel' | 'scriptCompiled' | 'scriptError' | '_createdBy' | '_createdAt' | 'userId' | 'token'
> & {
	channel: string;
};

export type INewOutgoingIntegration = Omit<
	IOutgoingIntegration,
	'channel' | 'scriptCompiled' | 'scriptError' | '_createdAt' | '_createdBy' | 'userId'
> & {
	channel?: string;
	token?: string;
};

export type IUpdateIncomingIntegration = Omit<
	IIncomingIntegration,
	'type' | 'channel' | 'scriptCompiled' | 'scriptError' | '_createdBy' | '_createdAt' | 'userId' | 'token' | 'username'
> & {
	channel?: string;
};

export type IUpdateOutgoingIntegration = Omit<
	IOutgoingIntegration,
	'type' | 'channel' | 'scriptCompiled' | 'scriptError' | '_createdAt' | '_createdBy' | 'userId'
> & {
	channel?: string | string[];
};
