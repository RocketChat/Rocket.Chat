import * as z from 'zod';

import { IRocketChatRecordSchema } from '../IRocketChatRecord.js';
import { TimestampSchema, type RequiredField } from '../utils.js';

export const MediaCallActorTypeSchema = z.enum(['user', 'sip']);

export type MediaCallActorType = z.infer<typeof MediaCallActorTypeSchema>;

export const MediaCallActorSchema = z.object({
	type: MediaCallActorTypeSchema,
	id: z.string(),
	contractId: z.string().optional(),
});

export type MediaCallActor<T extends MediaCallActorType = MediaCallActorType> = {
	type: T;
	id: string;
	contractId?: string;
};

type MediaCallSignedEntity<T extends MediaCallActor> = RequiredField<T, 'contractId'>;

export type MediaCallSignedActor<T extends MediaCallActorType = MediaCallActorType> = MediaCallSignedEntity<MediaCallActor<T>>;

export const ServerActorSchema = z.object({
	type: z.literal('server'),
	id: z.literal('server'),
});

export type ServerActor = z.infer<typeof ServerActorSchema>;

export const MediaCallContactInformationSchema = z.object({
	displayName: z.string().optional(),
	username: z.string().optional(),
	sipExtension: z.string().optional(),
});

export type MediaCallContactInformation = z.infer<typeof MediaCallContactInformationSchema>;

export const MediaCallContactSchema = MediaCallActorSchema.extend(MediaCallContactInformationSchema.shape);

export type MediaCallContact<T extends MediaCallActorType = MediaCallActorType> = MediaCallActor<T> & MediaCallContactInformation;

export const MediaCallSignedContactSchema = MediaCallContactSchema.required({ contractId: true });

export type MediaCallSignedContact<T extends MediaCallActorType = MediaCallActorType> = MediaCallSignedEntity<MediaCallContact<T>>;

/* The list of call states that may actually be stored on the collection is smaller than the list of call states that may be computed by the client class */
const MediaCallStateSchema = z.enum(['none', 'ringing', 'accepted', 'active', 'hangup']);

/**
 * What app refused a call, and what it said about it.
 *
 * `appName` is the app's name as of the moment it acted; an uninstalled app cannot be asked
 * for it.
 *
 * `text` always carries words a reader can read on its own.
 *
 * `i18n.ns` is always `app-<appId>` today and so derivable from `appId`. It is stored anyway
 * because this record has to still read years after the app is gone: a stored namespace
 * survives a change to that convention, a derived one does not.
 */
export const CallPreventionRecordSchema = z
	.object({
		appId: z.string(),
		appName: z.string(),
		text: z.string(),
		i18n: z
			.object({
				key: z.string(),
				ns: z.string(),
				args: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
			})
			.optional(),
	})
	.describe(
		"What app refused a call, and what it said about it.\n\n`appName` is the app's name as of the moment it acted; an uninstalled app cannot be asked\nfor it.\n\n`text` always carries words a reader can read on its own.\n\n`i18n.ns` is always `app-<appId>` today and so derivable from `appId`. It is stored anyway\nbecause this record has to still read years after the app is gone: a stored namespace\nsurvives a change to that convention, a derived one does not.",
	);

export type CallPreventionRecord = z.infer<typeof CallPreventionRecordSchema>;

export const IMediaCallSchema = IRocketChatRecordSchema.extend({
	service: z.literal('webrtc'),
	kind: z.literal('direct'),

	state: MediaCallStateSchema,

	createdBy: MediaCallContactSchema,
	createdAt: TimestampSchema,

	caller: MediaCallSignedContactSchema,
	callee: MediaCallContactSchema,

	ended: z.boolean(),
	endedBy: z.union([MediaCallActorSchema, ServerActorSchema]).optional(),
	endedAt: TimestampSchema.optional(),
	hangupReason: z.string().optional(),

	expiresAt: TimestampSchema,

	/** The timestamp of the moment the callee accepted the call */
	acceptedAt: TimestampSchema.optional().describe('The timestamp of the moment the callee accepted the call'),
	/** The timestamp of the moment either side reported the call as active for the first time */
	activatedAt: TimestampSchema.optional().describe(
		'The timestamp of the moment either side reported the call as active for the first time',
	),

	callerRequestedId: z.string().optional(),
	parentCallId: z.string().optional(),

	/** transferred* fields are filled as soon as the transfer is requested, but the old call will only end when the new one is created */
	transferredBy: MediaCallSignedContactSchema.optional().describe(
		'transferred* fields are filled as soon as the transfer is requested, but the old call will only end when the new one is created',
	),
	transferredTo: MediaCallContactSchema.optional(),
	transferredAt: TimestampSchema.optional(),

	/** The party whose line was diverted at the SIP level (from the Diversion header) */
	divertedBy: MediaCallContactSchema.optional().describe('The party whose line was diverted at the SIP level (from the Diversion header)'),

	/** Set only on a call an app refused */
	preventedBy: CallPreventionRecordSchema.optional().describe('Set only on a call an app refused'),

	uids: z.array(z.string()),

	/** The list of features that may be used in this call. Values are final once the call is accepted. */
	features: z.array(z.string()).describe('The list of features that may be used in this call. Values are final once the call is accepted.'),

	sipCallId: z.string().optional(),
});

export type IMediaCall = z.infer<typeof IMediaCallSchema>;
