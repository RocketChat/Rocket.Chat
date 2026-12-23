import Icons, { type Keys as IconName } from '@rocket.chat/icons';
import { MessageSurfaceLayoutSchema } from '@rocket.chat/ui-kit';
import * as z from 'zod';

import { ILivechatPrioritySchema } from '../ILivechatPriority';
import type { ILivechatVisitor } from '../ILivechatVisitor';
import { IOmnichannelServiceLevelAgreementsSchema } from '../IOmnichannelServiceLevelAgreements';
import { IRocketChatRecordSchema } from '../IRocketChatRecord';
import { IUserSchema, type IUser } from '../IUser';
import { TimestampSchema } from '../utils';
import { FilePropSchema } from './MessageAttachment/Files/FileProp';
import { MessageAttachmentSchema, type MessageAttachment } from './MessageAttachment/MessageAttachment';
import { RootSchema } from './RootSchema';

export const MessageUrlSchema = z.object({
	url: z.string(),
	source: z.string().optional(),
	meta: z.record(z.string(), z.string()),
	headers: z.object({ contentLength: z.string().optional(), contentType: z.string().optional() }).optional(),
	ignoreParse: z.boolean().optional(),
	parsedUrl: z
		.object({
			host: z.string().nullable(),
			hash: z.string().nullable(),
			pathname: z.string().nullable(),
			protocol: z.string().nullable(),
			port: z.string().nullable(),
			query: z.string().nullable(),
			search: z.string().nullable(),
			hostname: z.string().nullable(),
		})
		.optional(),
});

export type MessageUrl = z.infer<typeof MessageUrlSchema>;

const TeamMessageTypesValues = [
	'removed-user-from-team',
	'added-user-to-team',
	'ult',
	'user-converted-to-team',
	'user-converted-to-channel',
	'user-removed-room-from-team',
	'user-deleted-room-from-team',
	'user-added-room-to-team',
	'ujt',
] as const;

const LivechatMessageTypesValues = [
	'livechat_navigation_history',
	'livechat_transfer_history',
	'livechat_transcript_history',
	'livechat_video_call',
	'livechat_transfer_history_fallback',
	'livechat-close',
	'livechat-started',
	'omnichannel_priority_change_history',
	'omnichannel_sla_change_history',
	'omnichannel_placed_chat_on_hold',
	'omnichannel_on_hold_chat_resumed',
] as const;

const MessageTypes = [
	'e2e',
	'uj',
	'ui',
	'uir',
	'ul',
	'ru',
	'au',
	'mute_unmute',
	'r',
	'ut',
	'wm',
	'rm',
	'subscription-role-added',
	'subscription-role-removed',
	'room-archived',
	'room-unarchived',
	'room_changed_privacy',
	'room_changed_description',
	'room_changed_announcement',
	'room_changed_avatar',
	'room_changed_topic',
	'room_e2e_enabled',
	'room_e2e_disabled',
	'user-muted',
	'user-unmuted',
	'user-banned',
	'user-unbanned',
	'room-removed-read-only',
	'room-set-read-only',
	'room-allowed-reacting',
	'room-disallowed-reacting',
	'command',
	'videoconf',
	'message_pinned',
	'message_pinned_e2e',
	'new-moderator',
	'moderator-removed',
	'new-owner',
	'owner-removed',
	'new-leader',
	'leader-removed',
	'discussion-created',
	'abac-removed-user-from-room',
	'abac-removed-users-from-room',
	...TeamMessageTypesValues,
	...LivechatMessageTypesValues,
] as const;
export const MessageTypesValuesSchema = z.enum(MessageTypes);
export type MessageTypesValues = z.infer<typeof MessageTypesValuesSchema>;

export const TokenTypeSchema = z.enum(['code', 'inlinecode', 'bold', 'italic', 'strike', 'link']);
export type TokenType = z.infer<typeof TokenTypeSchema>;

export const TokenExtraSchema = z.object({
	highlight: z.boolean().optional(),
	noHtml: z.string().optional(),
});

export type TokenExtra = z.infer<typeof TokenExtraSchema>;

export const TokenSchema = TokenExtraSchema.extend({
	token: z.string(),
	text: z.string(),
	type: TokenTypeSchema.optional(),
});

export type Token = z.infer<typeof TokenSchema>;

export const MessageMentionSchema = z.object({
	type: z.enum(['user', 'team']).optional(), // mentions for 'all' and 'here' doesn't have type
	_id: z.string(),
	name: z.string().optional(),
	username: z.string().optional(),
	fname: z.string().optional(), // incase of channel mentions
});

export type MessageMention = z.infer<typeof MessageMentionSchema>;

const EncryptedContentV1Schema = z.object({
	algorithm: z.literal('rc.v1.aes-sha2'),
	ciphertext: z.string(),
});

const EncryptedContentV2Schema = z.object({
	algorithm: z.literal('rc.v2.aes-sha2'),
	ciphertext: z.string(),
	iv: z.string(), // Initialization Vector
	kid: z.string(), // ID of the key used to encrypt the message
});

export type MatrixThreadRelation = {
	'rel_type': 'm.thread';
	'event_id': string;
	'is_falling_back': boolean;
	'm.in_reply_to': { event_id: string };
};

const EncryptedContentFederationSchema = z.object({
	'algorithm': z.literal('m.megolm.v1.aes-sha2'),
	'ciphertext': z.string(),
	'session_id': z.string(),
	'sender_key': z.string().optional(),
	'device_id': z.string().optional(),
	'm.relates_to': z.record(z.string(), z.unknown()).optional(),
});

export type IEncryptedContentFederation = z.infer<typeof EncryptedContentFederationSchema>;

export const EncryptedContentSchema = z
	.discriminatedUnion('algorithm', [EncryptedContentV1Schema, EncryptedContentV2Schema, EncryptedContentFederationSchema])
	.meta({ type: 'object', discriminator: { propertyName: 'algorithm' } });

export type EncryptedContent = z.infer<typeof EncryptedContentSchema>;

export const IMessageSchema = z.object({
	...IRocketChatRecordSchema.shape,
	rid: z.string(),
	msg: z.string(),
	tmid: z.string().optional(),
	tshow: z.boolean().optional(),
	ts: TimestampSchema,
	mentions: z.array(MessageMentionSchema).optional(),

	groupable: z.boolean().optional(),
	get channels() {
		return z.array(z.object({ _id: z.string(), name: z.string().optional(), fname: z.string().optional() })).optional();
	},
	get u() {
		return IUserSchema.pick({ _id: true, username: true, name: true }).required({ _id: true, username: true });
	},
	blocks: MessageSurfaceLayoutSchema.optional(),
	alias: z.string().optional(),
	md: RootSchema.optional(),

	_hidden: z.boolean().optional(),
	imported: z.boolean().optional(),
	replies: z.array(z.string()).optional(),
	location: z
		.object({
			type: z.literal('Point'),
			coordinates: z.tuple([z.number(), z.number()]),
		})
		.optional(),
	starred: z.array(z.object({ _id: z.string() })).optional(),
	pinned: z.boolean().optional(),
	pinnedAt: TimestampSchema.optional(),
	get pinnedBy() {
		return IUserSchema.pick({ _id: true, username: true }).optional();
	},
	unread: z.boolean().optional(),
	temp: z.boolean().optional(),
	drid: z.string().optional(),
	tlm: TimestampSchema.optional(),

	dcount: z.number().optional(),
	tcount: z.number().optional(),
	t: MessageTypesValuesSchema.optional(),
	e2e: z.enum(['pending', 'done']).optional(),
	e2eMentions: z.object({ e2eUserMentions: z.array(z.string()).optional(), e2eChannelMentions: z.array(z.string()).optional() }).optional(),

	urls: z.array(MessageUrlSchema).optional(),

	/** @deprecated Deprecated */
	actionLinks: z
		.array(
			z.object({
				icon: z.enum(Object.keys(Icons) as [IconName, ...IconName[]]),
				i18nLabel: z.unknown(),
				label: z.string(),
				method_id: z.string(),
				params: z.string(),
			}),
		)
		.optional()
		.meta({ deprecated: true }),

	/** @deprecated Deprecated in favor of files */
	file: FilePropSchema.optional().meta({ deprecated: true }),
	fileUpload: z
		.object({
			publicFilePath: z.string(),
			type: z.string().optional(),
			size: z.number().optional(),
		})
		.optional(),
	files: z.array(FilePropSchema).optional(),
	get attachments() {
		return z.array(MessageAttachmentSchema).optional();
	},

	reactions: z
		.record(
			z.string(),
			z.object({
				names: z.array(z.string()).optional(),
				usernames: z.array(z.string()),
				federationReactionEventIds: z.record(z.string(), z.string()).optional(),
			}),
		)
		.optional(),

	private: z.boolean().optional(),
	/* @deprecated */
	bot: z.record(z.string(), z.any()).optional(),
	sentByEmail: z.boolean().optional(),
	webRtcCallEndTs: TimestampSchema.optional(),
	role: z.string().optional(),

	avatar: z.string().optional(),
	emoji: z.string().optional(),

	// Tokenization fields
	tokens: z.array(TokenSchema).optional(),
	html: z.string().optional(),
	// Messages sent from visitors have this field
	token: z.string().optional(),
	federation: z
		.object({
			eventId: z.string(),
			version: z.number().optional(),
			sender: z.string().optional(),
			originServerTs: z.number().optional(),
			replacement: z
				.object({
					eventId: z.string(),
					sender: z.string(),
					originServerTs: z.number(),
					content: EncryptedContentFederationSchema,
				})
				.optional(),
			replacementRevision: z.number().optional(),
		})
		.optional(),

	/* used when message type is "omnichannel_sla_change_history" */
	slaData: z
		.object({
			get definedBy() {
				return IUserSchema.pick({ _id: true, username: true });
			},
			sla: IOmnichannelServiceLevelAgreementsSchema.pick({ name: true }).optional(),
		})
		.optional(),

	/* used when message type is "omnichannel_priority_change_history" */
	priorityData: z
		.object({
			get definedBy() {
				return IUserSchema.pick({ _id: true, username: true });
			},
			priority: ILivechatPrioritySchema.pick({ name: true, i18n: true }).optional(),
		})
		.optional(),

	customFields: z.record(z.string(), z.any()).optional(),

	content: EncryptedContentSchema.optional(),

	// Read receipts migration flag
	receiptsArchived: z.boolean().optional(),
});

export type IMessage = z.infer<typeof IMessageSchema> & {
	/** Decrypted attachment metadata. Only present in the receiving client. */
	matrixMedia?: unknown;
};

export type EncryptedMessageContent = Required<Pick<IMessage, 'content'>>;

export function isEncryptedMessageContent(value: unknown): value is EncryptedMessageContent {
	return (
		typeof value === 'object' &&
		value !== null &&
		'content' in value &&
		typeof value.content === 'object' &&
		value.content !== null &&
		'algorithm' in value.content &&
		(value.content.algorithm === 'rc.v1.aes-sha2' || value.content.algorithm === 'rc.v2.aes-sha2') &&
		'ciphertext' in value.content &&
		typeof value.content.ciphertext === 'string' &&
		(value.content.algorithm === 'rc.v1.aes-sha2' ||
			(value.content.algorithm === 'rc.v2.aes-sha2' &&
				'iv' in value.content &&
				typeof value.content.iv === 'string' &&
				'kid' in value.content &&
				typeof value.content.kid === 'string'))
	);
}
interface ISystemMessage extends IMessage {
	t: MessageTypesValues;
}

export interface IEditedMessage extends IMessage {
	editedAt: Date;
	editedBy: Pick<IUser, '_id' | 'username'>;
}

export const isEditedMessage = (message: IMessage): message is IEditedMessage =>
	'editedAt' in message &&
	(message as { editedAt?: unknown }).editedAt instanceof Date &&
	'editedBy' in message &&
	typeof (message as { editedBy?: unknown }).editedBy === 'object' &&
	(message as { editedBy?: unknown }).editedBy !== null &&
	'_id' in (message as IEditedMessage).editedBy &&
	typeof (message as IEditedMessage).editedBy._id === 'string';

export const isSystemMessage = (message: IMessage): message is ISystemMessage =>
	message.t !== undefined && MessageTypes.includes(message.t);

export const isDeletedMessage = (message: IMessage): message is IEditedMessage => isEditedMessage(message) && message.t === 'rm';

interface IFederatedMessage extends IMessage {
	federation: NonNullable<IMessage['federation']>;
}

export const isMessageFromMatrixFederation = (message: IMessage): message is IFederatedMessage =>
	'federation' in message && Boolean(message.federation?.eventId);

export interface ITranslatedMessage extends IMessage {
	translations: { [key: string]: string } & { original?: string };
	translationProvider: string;
	autoTranslateShowInverse?: boolean;
	autoTranslateFetching?: boolean;
}

export const isTranslatedMessage = (message: IMessage): message is ITranslatedMessage => 'translations' in message;

export interface IThreadMainMessage extends IMessage {
	tcount: number;
	tlm: Date;
	replies: IUser['_id'][];
}
export interface IThreadMessage extends IMessage {
	tmid: string;
}

export const isThreadMainMessage = (message: IMessage): message is IThreadMainMessage => 'tcount' in message && 'tlm' in message;

export const isThreadMessage = (message: IMessage): message is IThreadMessage => !!message.tmid;

export interface IDiscussionMessage extends IMessage {
	drid: string;
	dlm?: Date;
	dcount: number;
}

export const isDiscussionMessage = (message: IMessage): message is IDiscussionMessage => !!message.drid;

export interface IOmnichannelSystemMessage extends IMessage {
	navigation?: {
		page: {
			title: string;
			location: {
				href: string;
			};
			token?: string;
		};
	};
	transferData?: {
		comment: string;
		transferredBy: {
			name?: string;
			username: string;
		};
		transferredTo: {
			name?: string;
			username: string;
		};
		nextDepartment?: {
			_id: string;
			name?: string;
		};
		scope: 'department' | 'agent' | 'queue';
	};
	requestData?: {
		type: 'visitor' | 'user';
		visitor?: ILivechatVisitor;
		user?: Pick<IUser, '_id' | 'name' | 'username' | 'utcOffset'> | null;
	};
	webRtcCallEndTs?: Date;
	comment?: string;
}

export interface IMessageInbox extends IMessage {
	// email inbox fields
	email?: {
		references?: string[];
		messageId?: string;
		thread?: string[];
	};
}

export const isIMessageInbox = (message: IMessage): message is IMessageInbox => 'email' in message;

export interface IE2EEMessage extends IMessage {
	t: 'e2e';
	e2e: 'pending' | 'done';
	content: EncryptedContent;
}

export interface IE2EEPinnedMessage extends IMessage {
	t: 'message_pinned_e2e';
	attachments: [MessageAttachment & { content: EncryptedContent }];
}

interface IVideoConfMessage extends IMessage {
	t: 'videoconf';
}

export const isE2EEMessage = (message: IMessage): message is IE2EEMessage => message.t === 'e2e';
export const isE2EEPinnedMessage = (message: IMessage): message is IE2EEPinnedMessage => message.t === 'message_pinned_e2e';
export const isVideoConfMessage = (message: IMessage): message is IVideoConfMessage => message.t === 'videoconf';

export type IMessageWithPendingFileImport = IMessage & {
	_importFile: {
		downloadUrl: string;
		id: string;
		size: number;
		name: string;
		external: boolean;
		source: 'slack' | 'hipchat-enterprise';
		original: Record<string, any>;
		rocketChatUrl?: string;
		downloaded?: boolean;
	};
};

interface IMessageFromVisitor extends IMessage {
	token: string;
}

export const isMessageFromVisitor = (message: IMessage): message is IMessageFromVisitor => 'token' in message;
