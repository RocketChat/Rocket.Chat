import type { UrlWithStringQuery } from 'node:url';

import type Icons from '@rocket.chat/icons';
import type { Root } from '@rocket.chat/message-parser';
import type { MessageSurfaceLayout } from '@rocket.chat/ui-kit';

import type { ILivechatPriority } from '../ILivechatPriority';
import type { ILivechatVisitor } from '../ILivechatVisitor';
import type { IOmnichannelServiceLevelAgreements } from '../IOmnichannelServiceLevelAgreements';
import type { IRocketChatRecord } from '../IRocketChatRecord';
import type { IRoom } from '../IRoom';
import type { ISecurityAccessRequirement, ISecurityLabel, ISecurityLabelMeta } from '../ISecurityLabel';
import type { IUser } from '../IUser';
import type { IMessageXmppForm } from '../IXmppForm';
import type { FileProp } from './MessageAttachment/Files/FileProp';
import type { MessageAttachment } from './MessageAttachment/MessageAttachment';

export type MessageUrl = {
	url: string;
	source?: string;
	meta: Record<string, string>;
	headers?: { contentLength?: string; contentType?: string };
	ignoreParse?: boolean;
	parsedUrl?: Pick<UrlWithStringQuery, 'host' | 'hash' | 'pathname' | 'protocol' | 'port' | 'query' | 'search' | 'hostname'>;
};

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
	'abac-security-labels-enabled',
	'abac-security-labels-disabled',
	'abac-security-labels-default-changed',
	...TeamMessageTypesValues,
	...LivechatMessageTypesValues,
] as const;
export type MessageTypesValues = (typeof MessageTypes)[number];

export type TokenType = 'code' | 'inlinecode' | 'bold' | 'italic' | 'strike' | 'link';
export type Token = {
	token: string;
	text: string;
	type?: TokenType;
	noHtml?: string;
} & TokenExtra;

export type TokenExtra = {
	highlight?: boolean;
	noHtml?: string;
};

export type MessageMention = {
	type?: 'user' | 'team'; // mentions for 'all' and 'here' doesn't have type
	_id: string;
	name?: string;
	username?: string;
	fname?: string; // incase of channel mentions
};

interface IEncryptedContent {
	algorithm: string;
	ciphertext: string;
}

interface IEncryptedContentV1 extends IEncryptedContent {
	algorithm: 'rc.v1.aes-sha2';
	ciphertext: string;
}

interface IEncryptedContentV2 extends IEncryptedContent {
	algorithm: 'rc.v2.aes-sha2';
	ciphertext: string;
	iv: string; // Initialization Vector
	kid: string; // ID of the key used to encrypt the message
}

interface IEncryptedContentFederation extends IEncryptedContent {
	algorithm: 'm.megolm.v1.aes-sha2';
	ciphertext: string;
}

export type EncryptedContent = IEncryptedContentV1 | IEncryptedContentV2 | IEncryptedContentFederation;

export interface IMessage extends IRocketChatRecord {
	rid: IRoom['_id'];
	msg: string;
	tmid?: string;
	tshow?: boolean;
	ts: Date;
	mentions?: MessageMention[];

	groupable?: boolean;
	channels?: Pick<IRoom, '_id' | 'name'>[];
	u: Required<Pick<IUser, '_id' | 'username'>> & Pick<IUser, 'name'>;
	blocks?: MessageSurfaceLayout;
	alias?: string;
	md?: Root;

	_hidden?: boolean;
	imported?: boolean;
	replies?: IUser['_id'][];
	location?: {
		type: 'Point';
		coordinates: [number, number];
	};
	starred?: { _id: IUser['_id'] }[];
	pinned?: boolean;
	pinnedAt?: Date;
	pinnedBy?: Pick<IUser, '_id' | 'username'>;
	unread?: boolean;
	temp?: boolean;
	drid?: IRoom['_id'];
	tlm?: Date;

	dcount?: number;
	tcount?: number;
	t?: MessageTypesValues;
	e2e?: 'pending' | 'done';
	e2eMentions?: { e2eUserMentions?: string[]; e2eChannelMentions?: string[] };

	urls?: MessageUrl[];

	/** @deprecated Deprecated */
	actionLinks?: {
		icon: keyof typeof Icons;
		i18nLabel: unknown;
		label: string;
		method_id: string;
		params: string;
	}[];

	/** @deprecated Deprecated in favor of files */
	file?: FileProp;
	fileUpload?: {
		publicFilePath: string;
		type?: string;
		size?: number;
	};
	files?: FileProp[];
	attachments?: MessageAttachment[];

	reactions?: {
		[key: string]: { names?: string[]; usernames: string[]; federationReactionEventIds?: Record<string, string> };
	};

	private?: boolean;
	/* @deprecated */
	bot?: Record<string, any>;
	sentByEmail?: boolean;
	webRtcCallEndTs?: Date;
	role?: string;

	avatar?: string;
	emoji?: string;

	// Tokenization fields
	tokens?: Token[];
	html?: string;
	// Messages sent from visitors have this field
	token?: string;
	federation?: {
		eventId: string;
		version?: number;
	};

	/* used when message type is "omnichannel_sla_change_history" */
	slaData?: {
		definedBy: Pick<IUser, '_id' | 'username'>;
		sla?: Pick<IOmnichannelServiceLevelAgreements, 'name'>;
	};

	/* used when message type is "omnichannel_priority_change_history" */
	priorityData?: {
		definedBy: Pick<IUser, '_id' | 'username'>;
		priority?: Pick<ILivechatPriority, 'name' | 'i18n'>;
	};

	customFields?: Record<string, any>;

	content?: EncryptedContent;

	// Read receipts migration flag
	receiptsArchived?: boolean;

	/** The message's confidentiality label; set by the server only, and never changed after the message is sent */
	securityLabel?: ISecurityLabel;
	securityLabelMeta?: ISecurityLabelMeta;
	/** What a reader must hold to read the message, derived from its label */
	securityAccess?: ISecurityAccessRequirement;

	/** The completed form the message is, when it is one: an item of the form's submitted node (fmn-spiral-6 pubsub-forms R7) */
	xmppForm?: IMessageXmppForm;
	/** The archive id the remote XMPP room this message was sent to gave it, which a retraction of it names (xmpp-server fmn-spiral-6 message-retraction R2) */
	xmppRoomStanzaId?: string;
}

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
	federation: {
		eventId: string;
	};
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
