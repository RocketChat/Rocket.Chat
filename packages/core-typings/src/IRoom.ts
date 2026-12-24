import * as z from 'zod';

import { IAbacAttributeDefinitionSchema, type IAbacAttributeDefinition } from './IAbacAttribute';
import type { ILivechatDepartment } from './ILivechatDepartment';
import type { ILivechatPriority } from './ILivechatPriority';
import type { ILivechatVisitor } from './ILivechatVisitor';
import { IMessageSchema, MessageTypesValuesSchema, type IMessage } from './IMessage';
import type { IOmnichannelServiceLevelAgreements } from './IOmnichannelServiceLevelAgreements';
import { IRocketChatRecordSchema } from './IRocketChatRecord';
import { IUserSchema, type IUser } from './IUser';
import { RoomTypeSchema } from './RoomType';
import { TimestampSchema, type Branded } from './utils';

/**
 * How a room is federated over native XMPP; such a room never sets `federated` ([ADR 0006](../../../ee/packages/xmpp-server/docs/adr/0006-remote-users-are-local-users-keyed-by-bare-jid.md)).
 * A `host-muc` room's `muc` is `<room>@<mucSubdomain>.<domain>`.
 */
export const IRoomXMPPFederationSchema = z.discriminatedUnion('role', [
	z.object({ version: z.literal(1), role: z.literal('dm'), origin: z.string(), with: z.string() }),
	z.object({ version: z.literal(1), role: z.literal('host-muc'), origin: z.string(), muc: z.string() }),
	z.object({ version: z.literal(1), role: z.literal('remote-muc'), origin: z.string(), muc: z.string() }),
]);

export type IRoomXMPPFederation = z.infer<typeof IRoomXMPPFederationSchema>;

const IMatrixRoomEncryptionSchema = z.object({
	algorithm: z.string(),
	rotation_period_ms: z.number().optional(),
	rotation_period_msgs: z.number().optional(),
});

export type IMatrixRoomEncryption = z.infer<typeof IMatrixRoomEncryptionSchema>;

const IRoomNativeFederationSchema = z.object({
	version: z.number(),
	// Matrix's room ID. Example: !XqJXqZxXqJXq:matrix.org
	mrid: z.string().min(1),
	origin: z.string().min(1),
	encryption: IMatrixRoomEncryptionSchema.optional(),
});

// A room can be saved before Matrix assigns its identity.
const IRoomPendingFederationSchema = z.strictObject({
	...IRoomNativeFederationSchema.shape,
	mrid: z.undefined().optional(),
	origin: z.undefined().optional(),
});

export const IRoomSchema = z.object({
	...IRocketChatRecordSchema.shape,
	t: RoomTypeSchema,
	name: z.string().optional(),
	fname: z.string().optional(),
	msgs: z.number(),
	default: z.boolean().optional(),
	broadcast: z.boolean().optional(),
	featured: z.literal(true).optional(),
	announcement: z.string().optional(),
	joinCodeRequired: z.boolean().optional(),
	announcementDetails: z
		.object({
			style: z.string().optional(),
		})
		.nullable()
		.optional(),
	encrypted: z.boolean().optional(),
	// The existence of an abac attribute definition indicates that ABAC is enabled for the room
	abacAttributes: z.array(IAbacAttributeDefinitionSchema).optional(),
	topic: z.string().optional(),

	reactWhenReadOnly: z.boolean().optional(),

	// TODO: this boolean might be an accident
	sysMes: z.union([z.array(MessageTypesValuesSchema), z.boolean()]).optional(),

	get u() {
		return IUserSchema.pick({ _id: true, username: true, name: true });
	},
	uids: z.array(z.string()).optional(),

	get lastMessage() {
		return IMessageSchema.optional();
	},
	lm: TimestampSchema.optional(),
	usersCount: z.number(),
	webRtcCallStartTime: TimestampSchema.optional(),
	servedBy: z
		.object({
			_id: z.string(),
		})
		.optional(),

	prid: z.string().optional(),
	pmid: z.string().optional(),

	avatarETag: z.string().optional(),

	teamMain: z.boolean().optional(),
	teamId: z.string().optional(),
	teamDefault: z.boolean().optional(),
	open: z.boolean().optional(),

	autoTranslateLanguage: z.string().optional(),
	autoTranslate: z.boolean().optional(),
	unread: z.number().optional(),
	alert: z.boolean().optional(),
	hideUnreadStatus: z.boolean().optional(),
	hideMentionStatus: z.boolean().optional(),

	muted: z.array(z.string()).optional(),
	unmuted: z.array(z.string()).optional(),

	usernames: z.array(z.string()).optional(),
	ts: TimestampSchema.optional(),

	cl: z.boolean().optional(),
	ro: z.boolean().optional(),
	favorite: z.boolean().optional(),
	archived: z.boolean().optional(),
	description: z.string().optional(),
	e2eKeyId: z.string().optional(),

	/* @deprecated */
	federated: z.boolean().optional(),
	federation: z.union([IRoomNativeFederationSchema, IRoomPendingFederationSchema]).optional(),
	xmppFederation: IRoomXMPPFederationSchema.optional(),
	/* @deprecated */
	customFields: z.record(z.string(), z.any()).optional(),

	usersWaitingForE2EKeys: z.array(z.object({ userId: z.string(), ts: TimestampSchema })).optional(),

	/**
	 * @deprecated Using `boolean` is deprecated. Use `number` instead.
	 */
	rolePrioritiesCreated: z.union([z.number(), z.boolean()]).optional().meta({ deprecated: true }),
});

export type IRoom = z.infer<typeof IRoomSchema>;

export const IDirectoryChannelResultSchema = IRoomSchema.pick({
	_id: true,
	t: true,
	usersCount: true,
	name: true,
	fname: true,
	description: true,
	topic: true,
	lastMessage: true,
	ts: true,
	archived: true,
	default: true,
	featured: true,
	prid: true,
	teamId: true,
	teamMain: true,
	federated: true,
}).extend({
	belongsTo: z.string().optional(),
	roomsCount: z.number().optional(),
});

export type IDirectoryChannelResult = z.infer<typeof IDirectoryChannelResultSchema>;

export const isRoomWithJoinCode = (room: Partial<IRoom>): room is IRoomWithJoinCode =>
	'joinCodeRequired' in room && (room as any).joinCodeRequired === true;

export interface IRoomWithJoinCode extends IRoom {
	joinCodeRequired: true;
	joinCode: string;
}

export interface IRoomFederated extends IRoom {
	_id: Branded<string, 'IRoomFederated'>;
	federated: true;
}

export interface IRoomNativeFederated extends IRoomFederated {
	federation: z.infer<typeof IRoomNativeFederationSchema>;
}

export const isRoomFederated = (room: Partial<IRoom>): room is IRoomFederated => 'federated' in room && room.federated === true;

/** Includes rooms that still need to be provisioned on Matrix. */
export const hasRoomNativeFederation = (room: Partial<IRoom>): room is IRoomFederated & Required<Pick<IRoom, 'federation'>> =>
	isRoomFederated(room) && room.federation !== undefined;

export const isRoomNativeFederated = (room: Partial<IRoom>): room is IRoomNativeFederated =>
	hasRoomNativeFederation(room) &&
	typeof room.federation.version === 'number' &&
	typeof room.federation.mrid === 'string' &&
	room.federation.mrid.length > 0 &&
	typeof room.federation.origin === 'string' &&
	room.federation.origin.length > 0;

export interface IRoomXMPPFederated extends IRoom {
	xmppFederation: IRoomXMPPFederation;
}

export const isRoomXMPPFederated = (room: Partial<IRoom>): room is IRoomXMPPFederated =>
	'xmppFederation' in room && (room as Partial<IRoomXMPPFederated>).xmppFederation !== undefined;

/** A MUC room hosted by this server. */
export interface IRoomXMPPHostedMuc extends IRoomXMPPFederated {
	xmppFederation: Extract<IRoomXMPPFederation, { role: 'host-muc' }>;
}

export const isRoomXMPPHostedMuc = (room: Partial<IRoom>): room is IRoomXMPPHostedMuc =>
	isRoomXMPPFederated(room) && room.xmppFederation.role === 'host-muc' && !!room.xmppFederation.muc;

/** The shadow of a MUC hosted elsewhere; `muc` is the remote room JID we join as a client. */
export interface IRoomXMPPRemoteMuc extends IRoomXMPPFederated {
	xmppFederation: Extract<IRoomXMPPFederation, { role: 'remote-muc' }>;
}

export const isRoomXMPPRemoteMuc = (room: Partial<IRoom>): room is IRoomXMPPRemoteMuc =>
	isRoomXMPPFederated(room) && room.xmppFederation.role === 'remote-muc' && !!room.xmppFederation.muc;

export interface ICreatedRoom extends IRoom {
	rid: string;
	inserted: boolean;
}

export interface ITeamRoom extends IRoom {
	teamMain: boolean;
	teamId: string;
}

export const isTeamRoom = (room: Partial<IRoom>): room is ITeamRoom => !!room.teamMain;
export const isPrivateTeamRoom = (room: Partial<IRoom>): room is ITeamRoom => isTeamRoom(room) && room.t === 'p';
export const isPublicTeamRoom = (room: Partial<IRoom>): room is ITeamRoom => isTeamRoom(room) && room.t === 'c';

export const isDiscussion = (room: Partial<IRoom>): room is IRoom => !!room.prid;
export const isPrivateDiscussion = (room: Partial<IRoom>): room is IRoom => isDiscussion(room) && room.t === 'p';
export const isPublicDiscussion = (room: Partial<IRoom>): room is IRoom => isDiscussion(room) && room.t === 'c';

export const isPublicRoom = (room: Partial<IRoom>): room is IRoom => room.t === 'c';
export const isPrivateRoom = (room: Partial<IRoom>): room is IRoom => room.t === 'p';

export const isABACManagedRoom = (room: Partial<IRoom>): room is IRoom & { abacAttributes: IAbacAttributeDefinition[] } =>
	room?.t === 'p' && Array.isArray(room?.abacAttributes) && room.abacAttributes.length > 0;

export interface IDirectMessageRoom extends Omit<IRoom, 'default' | 'featured' | 'u' | 'name'> {
	t: 'd';
	uids: Array<string>;
	usernames: Array<NonNullable<IUser['username']>>;
}

export const isDirectMessageRoom = (room: Partial<IRoom> | IDirectMessageRoom): room is IDirectMessageRoom => room.t === 'd';
export const isMultipleDirectMessageRoom = (room: IRoom | IDirectMessageRoom): room is IDirectMessageRoom =>
	isDirectMessageRoom(room) && room.uids.length > 2;

export enum OmnichannelSourceType {
	WIDGET = 'widget',
	EMAIL = 'email',
	SMS = 'sms',
	APP = 'app',
	API = 'api',
	OTHER = 'other', // catch-all source type
}

export interface IOmnichannelSource {
	// TODO: looks like this is not so required as the definition suggests
	// The source, or client, which created the Omnichannel room
	type: OmnichannelSourceType;
	// An optional identification of external sources, such as an App
	id?: string;
	// A human readable alias that goes with the ID, for post analytical purposes
	alias?: string;
	// A label to be shown in the room info
	label?: string;
	// The sidebar icon
	sidebarIcon?: string;
	// The default sidebar icon
	defaultIcon?: string;
	// The destination of the message (e.g widget host, email address, whatsapp number, etc)
	destination?: string;
}

export interface IOmnichannelSourceFromApp extends IOmnichannelSource {
	type: OmnichannelSourceType.APP;
	id: string;
	label: string;
	sidebarIcon?: string;
	defaultIcon?: string;
	alias?: string;
	destination?: string;
}

export interface IOmnichannelGenericRoom extends Omit<IRoom, 'default' | 'featured' | 'broadcast'> {
	t: 'l';
	v: Pick<ILivechatVisitor, '_id' | 'username' | 'status' | 'name' | 'token' | 'activity'> & {
		lastMessageTs?: Date;
		phone?: string;
	};
	email?: {
		// Data used when the room is created from an email, via email Integration.
		inbox: string;
		thread: string[];
		replyTo: string;
		subject?: string;
	};
	source: IOmnichannelSource;

	// Note: this field is used only for email transcripts. For Pdf transcripts, we have a separate field.
	transcriptRequest?: {
		email: string; // the email address to send the transcript to
		subject: string; // the subject of the email
		requestedAt: Date;
		requestedBy: Pick<IUser, '_id' | 'username' | 'name' | 'utcOffset'>;
	};

	servedBy?: {
		_id: string;
		ts: Date;
		username: IUser['username'];
	};
	onHold?: boolean;
	departmentId?: string;

	lastMessage?: IMessage & { token?: string };

	tags?: string[];
	closedAt?: Date;
	metrics?: {
		serviceTimeDuration?: number;
	};
	// set to true when the room is waiting for a response from the visitor
	waitingResponse: any;
	// contains information about the last response from an agent
	responseBy?: {
		_id: string;
		username: string;

		// when the agent first responded to the visitor after the latest message from visitor
		// this will reset when the visitor sends a new message
		firstResponseTs: Date;

		// when the agent last responded to the visitor
		// This is almost the same as firstResponseTs, but here we hold the timestamp of the last response
		// and it gets updated after each message from agent
		// So if an agent sends multiple messages to visitor, then firstResponseTs will store timestamp
		// of their first reply, and lastMessageTs will store timestamp of their latest response
		lastMessageTs: Date;
	};

	livechatData: any;
	queuedAt?: Date;

	status?: 'queued' | 'taken' | 'ready'; // TODO: missing types for this

	ts: Date;
	label?: string;
	crmData?: unknown;

	// optional keys for closed rooms
	closer?: 'user' | 'visitor';
	closedBy?: {
		_id: string;
		username: IUser['username'];
	};
	closingMessage?: IMessage;

	departmentAncestors?: string[];

	contactId?: string;
}

export interface IOmnichannelRoom extends IOmnichannelGenericRoom {
	t: 'l';
	omnichannel?: {
		predictedVisitorAbandonmentAt: Date;
	};
	// sms field is used when the room is created from one of the internal SMS integrations (e.g. Twilio)
	sms?: {
		from: string;
	};

	// Following props are used for priorities feature
	priorityId?: string;
	priorityWeight: ILivechatPriority['sortItem']; // It should always have a default value for sorting mechanism to work

	// Following props are used for SLA feature
	slaId?: string;
	estimatedWaitingTimeQueue: IOmnichannelServiceLevelAgreements['dueTimeInMinutes']; // It should always have a default value for sorting mechanism to work

	// The ID of the pdf file generated for the transcript
	// This will help if we want to have this file shown on other places of the UI
	pdfTranscriptFileId?: string;

	metrics?: {
		serviceTimeDuration?: number;
		chatDuration?: number;
		v?: {
			lq: Date;
		};
		servedBy?: {
			lr: Date;
		};
		response?: {
			tt: number;
			total: number;
			avg: number;
			ft: number;
			fd?: number;
		};
		reaction?: {
			tt: number;
			ft: number;
			fd?: number;
		};
	};

	// Both fields are being used for the auto transfer feature for unanswered chats
	// which is controlled by Livechat_auto_transfer_chat_timeout setting
	autoTransferredAt?: Date;
	autoTransferOngoing?: boolean;

	verified?: boolean;
}

export type IOmnichannelRoomClosingInfo = Pick<IOmnichannelGenericRoom, 'closer' | 'closedBy' | 'closedAt' | 'tags'> & {
	serviceTimeDuration?: number;
	chatDuration: number;
};

export type IOmnichannelRoomWithDepartment = IOmnichannelRoom & { department?: ILivechatDepartment };

export const isOmnichannelRoom = (room: Pick<IRoom, 't'>): room is IOmnichannelRoom & IRoom => room.t === 'l';

export const isOmnichannelSourceFromApp = (source: IOmnichannelSource): source is IOmnichannelSourceFromApp => {
	return source?.type === OmnichannelSourceType.APP;
};

export type IOmnichannelRoomInfo = Pick<Partial<IOmnichannelRoom>, 'sms' | 'email'> & Pick<IOmnichannelRoom, 'source'>;

export type IOmnichannelRoomExtraData = Pick<Partial<IOmnichannelRoom>, 'customFields' | 'source'> & { sla?: string };

export type IOmnichannelInquiryExtraData = IOmnichannelRoomExtraData & { priority?: string };

export type RoomAdminFieldsType =
	| '_id'
	| 'prid'
	| 'fname'
	| 'name'
	| 't'
	| 'cl'
	| 'u'
	| 'usernames'
	| 'ts'
	| 'usersCount'
	| 'muted'
	| 'unmuted'
	| 'ro'
	| 'default'
	| 'favorite'
	| 'featured'
	| 'reactWhenReadOnly'
	| 'topic'
	| 'msgs'
	| 'archived'
	| 'teamId'
	| 'teamMain'
	| 'announcement'
	| 'description'
	| 'customFields'
	| 'broadcast'
	| 'uids'
	| 'avatarETag'
	| 'abacAttributes';

export const IRoomAdminSchema = IRoomSchema.pick({
	_id: true,
	prid: true,
	fname: true,
	name: true,
	t: true,
	cl: true,
	u: true,
	usernames: true,
	ts: true,
	usersCount: true,
	muted: true,
	unmuted: true,
	ro: true,
	default: true,
	favorite: true,
	featured: true,
	reactWhenReadOnly: true,
	topic: true,
	msgs: true,
	archived: true,
	teamId: true,
	teamMain: true,
	announcement: true,
	description: true,
	customFields: true,
	broadcast: true,
	uids: true,
	avatarETag: true,
	abacAttributes: true,
});

export type IRoomAdmin = z.infer<typeof IRoomAdminSchema>;

export type IRoomAbacRedaction = { abacAttributesRedacted?: boolean };

export type IRoomAdminWithAbacRedaction = IRoomAdmin & IRoomAbacRedaction;

export interface IRoomWithRetentionPolicy extends IRoom {
	retention: {
		enabled?: boolean;
		maxAge: number;
		filesOnly: boolean;
		excludePinned: boolean;
		ignoreThreads: boolean;
		overrideGlobal?: boolean;
	};
}

export const ROOM_ROLE_PRIORITY_MAP = {
	owner: 0,
	leader: 250,
	moderator: 500,
	default: 10000,
};
