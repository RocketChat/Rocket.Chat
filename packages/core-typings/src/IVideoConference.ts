import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord';
import type { IRoom } from './IRoom';
import { IUserSchema, type IUser } from './IUser';
import { TimestampSchema, type AtLeast } from './utils';

export type DirectCallParams = {
	uid: IUser['_id'];
	rid: IRoom['_id'];
	callId: string;
};

export type DirectCallData = DirectCallParams & {
	dismissed: boolean;
};

export type ProviderCapabilities = {
	mic?: boolean;
	cam?: boolean;
	title?: boolean;
};

export type CallPreferences = {
	mic?: boolean;
	cam?: boolean;
};

export enum VideoConferenceStatus {
	CALLING = 0,
	STARTED = 1,
	EXPIRED = 2,
	ENDED = 3,
	DECLINED = 4,
}

export const VideoConferenceStatusSchema = z.enum(VideoConferenceStatus);

export const DirectCallInstructionsSchema = z.object({
	type: z.literal('direct'),
	calleeId: z.string(),
	callId: z.string(),
});

export type DirectCallInstructions = z.infer<typeof DirectCallInstructionsSchema>;

export const ConferenceInstructionsSchema = z.object({
	type: z.literal('videoconference'),
	callId: z.string(),
	rid: z.string(),
});

export type ConferenceInstructions = z.infer<typeof ConferenceInstructionsSchema>;

export const LivechatInstructionsSchema = z.object({
	type: z.literal('livechat'),
	callId: z.string(),
});

export type LivechatInstructions = z.infer<typeof LivechatInstructionsSchema>;

export const VideoConferenceTypeSchema = z.enum(['direct', 'videoconference', 'livechat', 'voip']);

export type VideoConferenceType = z.infer<typeof VideoConferenceTypeSchema>;

/**
 * A conference **member**, which is not the same as someone currently in the call. Membership authorizes
 * joining and never expires.
 */
/** How a departure was recorded: the member's own client, or their presence lease running out. */
export const VideoConferenceLeaveReasonSchema = z.enum(['reported', 'timeout']);

export type VideoConferenceLeaveReason = z.infer<typeof VideoConferenceLeaveReasonSchema>;

/**
 * Where a member of a federated conference publishes their media. Each homeserver's members publish on that
 * homeserver's SFU, so this is what tells a client which connection carries whose media.
 */
export const VideoConferenceMemberFederationSchema = z
	.object({
		/** The member's homeserver, which owns the SFU they publish on. */
		serverName: z.string().describe("The member's homeserver, which owns the SFU they publish on."),
		/** Tells that SFU apart from others on the same homeserver: see `getMatrixRTCTransportKey`. */
		transport: z.string().describe('Tells that SFU apart from others on the same homeserver: see `getMatrixRTCTransportKey`.'),
		/** The LiveKit identity the member publishes as. */
		livekitIdentity: z.string().describe('The LiveKit identity the member publishes as.'),
		/** Other identities the member may publish as: see `IMatrixRTCMembership.livekitIdentityAliases`. */
		livekitIdentityAliases: z
			.array(z.string())
			.optional()
			.describe('Other identities the member may publish as: see `IMatrixRTCMembership.livekitIdentityAliases`.'),
		/**
		 * When a member of another server raised their hand, as the room says. Hands of this server's members travel over
		 * the call itself, so theirs are never here.
		 */
		handRaisedAt: TimestampSchema.optional().describe(
			"When a member of another server raised their hand, as the room says. Hands of this server's members travel over the call itself, so theirs are never here.",
		),
		/** A member of this server, publishing on its own SFU. */
		local: z.boolean().describe('A member of this server, publishing on its own SFU.'),
	})
	.describe(
		"Where a member of a federated conference publishes their media. Each homeserver's members publish on that homeserver's SFU, so this is what tells a client which connection carries whose media.",
	);

export type VideoConferenceMemberFederation = z.infer<typeof VideoConferenceMemberFederationSchema>;

/** The MatrixRTC session a conference in a federated room mirrors. */
export const VideoConferenceFederationSchema = z
	.object({
		/** The Matrix room the session lives in. */
		mrid: z.string().describe('The Matrix room the session lives in.'),
		slotId: z.string(),
	})
	.describe('The MatrixRTC session a conference in a federated room mirrors.');

export type VideoConferenceFederation = z.infer<typeof VideoConferenceFederationSchema>;

export const IVideoConferenceUserSchema = IUserSchema.pick({ _id: true, username: true, name: true })
	.required()
	.extend({
		avatarETag: z.string().nullable(),
		/** When the user became a member of the conference. */
		ts: TimestampSchema.describe('When the user became a member of the conference.'),
		joined: z.boolean().optional(),
		joinedAt: TimestampSchema.optional(),
		/** The member dismissed the call. Not exclusive with `joined` — they can decline and join later. */
		declined: z
			.boolean()
			.optional()
			.describe('The member dismissed the call. Not exclusive with `joined` — they can decline and join later.'),
		declinedAt: TimestampSchema.optional(),
		/** When they left the call. Cleared if they rejoin, so it only ever describes the latest departure. */
		leftAt: TimestampSchema.optional().describe(
			'When they left the call. Cleared if they rejoin, so it only ever describes the latest departure.',
		),
		/** How the departure was learned. Absent means reported, which is how pre-existing entries read. */
		leftReason: VideoConferenceLeaveReasonSchema.optional().describe(
			'How the departure was learned. Absent means reported, which is how pre-existing entries read.',
		),
		/** When there was last evidence this member was still in the call. */
		lastSeenAt: TimestampSchema.optional().describe('When there was last evidence this member was still in the call.'),
		/** When they were last rung. Tells a phone ringing now from one rung and ignored. */
		ringingAt: TimestampSchema.optional().describe('When they were last rung. Tells a phone ringing now from one rung and ignored.'),
		/** Where the member publishes, in a conference mirroring a MatrixRTC session. */
		federation: VideoConferenceMemberFederationSchema.optional().describe(
			'Where the member publishes, in a conference mirroring a MatrixRTC session.',
		),
	});

export type IVideoConferenceUser = z.infer<typeof IVideoConferenceUserSchema>;

/** Absent `joined` predates the flag, and entries were only written on join then — so absent reads as joined. */
export const hasJoinedVideoConference = (user: Pick<IVideoConferenceUser, 'joined'>): boolean => user.joined !== false;

/** Whether a member is in the call right now. `joined` never returns to false, so `leftAt` is the other half. */
export const isInVideoConference = (user: Pick<IVideoConferenceUser, 'joined' | 'leftAt'>): boolean =>
	hasJoinedVideoConference(user) && !user.leftAt;

/** How long a ring is assumed to still be ringing. The callee's client aborts at 10s; this covers the trip. */
export const VIDEO_CONF_RINGING_WINDOW_MS = 15_000;

/**
 * How many people one ring may reach — a property of the broadcast, not of the conference.
 *
 * `add-participants` caps its batch at the same number, which is what stops an add from silently ringing only
 * part of itself.
 */
export const RING_RECIPIENTS_LIMIT = 10;

/** Whether this member's phone is ringing right now — as opposed to having been rung and done nothing. */
export const isRingingVideoConferenceMember = (
	user: Pick<IVideoConferenceUser, 'ringingAt' | 'declined' | 'declinedAt'>,
	now = Date.now(),
): boolean => {
	if (!user.ringingAt) {
		return false;
	}

	// Answering by declining stops the ringing, even inside the window.
	if (user.declined && user.declinedAt && user.declinedAt.getTime() >= user.ringingAt.getTime()) {
		return false;
	}

	return now - user.ringingAt.getTime() < VIDEO_CONF_RINGING_WINDOW_MS;
};

export const IVideoConferenceSchema = IRocketChatRecordSchema.extend({
	type: VideoConferenceTypeSchema,
	rid: z.string(),
	users: z.array(IVideoConferenceUserSchema),
	status: VideoConferenceStatusSchema,
	messages: z.object({
		started: z.string().optional(),
		ended: z.string().optional(),
	}),
	url: z.string().optional(),

	createdBy: IVideoConferenceUserSchema.pick({ _id: true, username: true, name: true }),
	createdAt: TimestampSchema,

	endedBy: IVideoConferenceUserSchema.pick({ _id: true, username: true, name: true }).optional(),
	endedAt: TimestampSchema.optional(),

	providerName: z.string(),
	providerData: z.record(z.string(), z.any()).optional(),

	ringing: z.boolean().optional(),
	discussionRid: z.string().optional(),
	/** Present when the conference runs in a federated room, as one MatrixRTC session shared with other homeservers. */
	federation: VideoConferenceFederationSchema.optional().describe(
		'Present when the conference runs in a federated room, as one MatrixRTC session shared with other homeservers.',
	),
});

export type IVideoConference = z.infer<typeof IVideoConferenceSchema>;

export const IDirectVideoConferenceSchema = IVideoConferenceSchema.extend({
	type: z.literal('direct'),
});

export type IDirectVideoConference = z.infer<typeof IDirectVideoConferenceSchema>;

export const IGroupVideoConferenceSchema = IVideoConferenceSchema.extend({
	type: z.literal('videoconference'),
	anonymousUsers: z.number(),
	title: z.string(),
});

export type IGroupVideoConference = z.infer<typeof IGroupVideoConferenceSchema>;

export const ILivechatVideoConferenceSchema = IVideoConferenceSchema.extend({
	type: z.literal('livechat'),
});

export type ILivechatVideoConference = z.infer<typeof ILivechatVideoConferenceSchema>;

export const IVoIPVideoConferenceSchema = IVideoConferenceSchema.extend({
	type: z.literal('voip'),
	externalId: z.string(),

	callerExtension: z.string().optional(),
	calleeExtension: z.string().optional(),
	external: z.boolean().optional(),
	transferred: z.boolean().optional(),
	duration: z.number().optional(),

	events: z.object({
		outgoing: z.boolean().optional(),
		hold: z.boolean().optional(),
		park: z.boolean().optional(),
		bridge: z.boolean().optional(),
		answer: z.boolean().optional(),
	}),
});

export type IVoIPVideoConference = z.infer<typeof IVoIPVideoConferenceSchema>;

/**
 * Where a conference's chat lives and who cannot read it.
 *
 * Conference membership grants no room access, so a member added from outside takes part without seeing it.
 */
export type VideoConferenceChatAccess = {
	rid: IRoom['_id'];
	/** Display name of the room the chat lives in — the history that would be exposed by inviting. */
	name: string;
	type: IRoom['t'];
	membersWithoutAccess: IUser['_id'][];
	/** Whether that room can take the missing members in: a DM can't, so its chat has to move instead. */
	canInvite: boolean;
};

/**
 * A running call the reader may join, as the sidebar and navbar list it.
 *
 * Deliberately not the conference record: a list needs only enough to decide whether to walk in.
 */
export type JoinableVideoConference = {
	callId: IVideoConference['_id'];
	/** What to call it: the conference's own title, or the room's name. */
	name: string;
	createdAt: Date;
	/** How many people are in it right now. Never zero — an empty call isn't offered. */
	usersCount: number;
	/** A few of the people in it, for faces in a list. Capped on the server; `usersCount` is the whole truth. */
	participants: Pick<IVideoConferenceUser, '_id' | 'username' | 'name'>[];
	/** Whether the reader is one of them, which is what makes joining another call a matter of leaving this one. */
	joined: boolean;
	/** Whether the reader already turned this call down. The sidebar hides those. */
	declined: boolean;
	/** When this reader was last rung. Whether it is still live is the reader's to decide. */
	ringingAt?: Date;
};

/** How to give the missing members access: bring them into the room, or move the chat to a discussion. */
export type VideoConferenceChatAccessMode = 'invite' | 'discussion';

export type ExternalVideoConference = IDirectVideoConference | IGroupVideoConference | ILivechatVideoConference;

type InternalVideoConference = IVoIPVideoConference;

export type VideoConference = ExternalVideoConference | InternalVideoConference;

export const VideoConferenceSchema = z.discriminatedUnion('type', [
	IDirectVideoConferenceSchema,
	IGroupVideoConferenceSchema,
	ILivechatVideoConferenceSchema,
	IVoIPVideoConferenceSchema,
]);

export const VideoConferenceInstructionsSchema = z.discriminatedUnion('type', [
	DirectCallInstructionsSchema,
	ConferenceInstructionsSchema,
	LivechatInstructionsSchema,
]);

export type VideoConferenceInstructions = DirectCallInstructions | ConferenceInstructions | LivechatInstructions;

export const isDirectVideoConference = (call: VideoConference | undefined | null): call is IDirectVideoConference => {
	return call?.type === 'direct';
};

export const isGroupVideoConference = (call: VideoConference | undefined | null): call is IGroupVideoConference => {
	return call?.type === 'videoconference';
};

export const isLivechatVideoConference = (call: VideoConference | undefined | null): call is ILivechatVideoConference => {
	return call?.type === 'livechat';
};

type GroupVideoConferenceCreateData = Omit<IGroupVideoConference, 'createdBy'> & { createdBy: IUser['_id'] };
type DirectVideoConferenceCreateData = Omit<IDirectVideoConference, 'createdBy'> & { createdBy: IUser['_id'] };
type LivechatVideoConferenceCreateData = Omit<ILivechatVideoConference, 'createdBy'> & { createdBy: IUser['_id'] };
type VoIPVideoConferenceCreateData = Omit<IVoIPVideoConference, 'createdBy'> & { createdBy: IUser['_id'] };

export type VideoConferenceCreateData = AtLeast<
	DirectVideoConferenceCreateData | GroupVideoConferenceCreateData | LivechatVideoConferenceCreateData | VoIPVideoConferenceCreateData,
	'createdBy' | 'type' | 'rid' | 'providerName' | 'providerData'
>;
