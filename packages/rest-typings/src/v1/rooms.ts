import type {
	ClassificationBannerPayload,
	IMessage,
	IRoom,
	IRoomAbacRedaction,
	IUser,
	RoomAdminFieldsType,
	IUpload,
	IE2EEMessage,
	ITeam,
	ISubscription,
	RequiredField,
	MessageTypesValues,
} from '@rocket.chat/core-typings';

import { ajv, ajvQuery } from './Ajv';
import { paginationQueryProperties } from './pagination';
import type { PaginatedRequest } from '../helpers/PaginatedRequest';
import type { PaginatedResult } from '../helpers/PaginatedResult';

type RoomsAutoCompleteChannelAndPrivateProps = { selector: string };

const RoomsAutoCompleteChannelAndPrivateSchema = {
	type: 'object',
	properties: {
		selector: {
			type: 'string',
			description:
				'A JSON-encoded object with the text to match in `name`, for example `{"name":"gen"}`. A room matches when its name or display name starts with this text, ignoring case.',
		},
	},
	required: ['selector'],
	additionalProperties: false,
};

export const isRoomsAutoCompleteChannelAndPrivateProps = ajvQuery.compile<RoomsAutoCompleteChannelAndPrivateProps>(
	RoomsAutoCompleteChannelAndPrivateSchema,
);

type RoomsAutocompleteChannelAndPrivateWithPaginationProps = PaginatedRequest<{ selector: string }>;

const RoomsAutocompleteChannelAndPrivateWithPaginationSchema = {
	type: 'object',
	properties: {
		selector: {
			type: 'string',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
		query: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['selector'],
	additionalProperties: false,
};

export const isRoomsAutocompleteChannelAndPrivateWithPaginationProps =
	ajvQuery.compile<RoomsAutocompleteChannelAndPrivateWithPaginationProps>(RoomsAutocompleteChannelAndPrivateWithPaginationSchema);

type RoomsAutocompleteAvailableForTeamsProps = { name?: string };

export type RoomAvailableForTeams = Pick<IRoom, '_id' | 'fname' | 'name' | 't' | 'avatarETag' | 'prid'> & { hasAbacAttributes: boolean };

const RoomsAutocompleteAvailableForTeamsSchema = {
	type: 'object',
	properties: {
		name: {
			type: 'string',
			description: 'Keeps only the rooms whose name starts with this text, ignoring case. When omitted, no name filter is applied.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isRoomsAutocompleteAvailableForTeamsProps = ajvQuery.compile<RoomsAutocompleteAvailableForTeamsProps>(
	RoomsAutocompleteAvailableForTeamsSchema,
);

type RoomsAutocompleteAdminRoomsPayload = { selector: string };

const RoomsAutocompleteAdminRoomsPayloadSchema = {
	type: 'object',
	properties: {
		selector: {
			type: 'string',
		},
	},
	required: ['selector'],
	additionalProperties: false,
};

export const isRoomsAutocompleteAdminRoomsPayload = ajvQuery.compile<RoomsAutocompleteAdminRoomsPayload>(
	RoomsAutocompleteAdminRoomsPayloadSchema,
);

type BaseRoomsProps = { roomId: string } | { roomName: string };
type RoomsInfoProps = BaseRoomsProps;

const roomIdOrNameQueryProperties = {
	roomId: {
		type: 'string',
		description: 'The room id. Send this or `roomName`. When both are sent, `roomId` is used.',
	},
	roomName: {
		type: 'string',
		description: 'The room name, not its display name. Send this or `roomId`.',
	},
} as const;

const roomIdOrNameRequired = [{ required: ['roomId'] }, { required: ['roomName'] }];

// additionalProperties: rooms.info, rooms.get and rooms.getDiscussions had no schema and accepted and ignored any other key, including the removed `query` and `fields` params.
const RoomsInfoSchema = {
	type: 'object',
	properties: roomIdOrNameQueryProperties,
	anyOf: roomIdOrNameRequired,
	additionalProperties: true,
};

export const isRoomsInfoProps = ajvQuery.compile<RoomsInfoProps>(RoomsInfoSchema);

export type RoomsGetProps = { updatedSince?: string };

const RoomsGetSchema = {
	type: 'object',
	properties: {
		updatedSince: {
			type: 'string',
			description:
				'A date, for example in ISO 8601 format (`2024-01-31T12:00:00.000Z`). Returns only the rooms changed or deleted after this date. When omitted, returns every subscribed room.',
		},
	},
	additionalProperties: true,
};

export const isRoomsGetProps = ajvQuery.compile<RoomsGetProps>(RoomsGetSchema);

type RoomsGetDiscussionsProps = PaginatedRequest<BaseRoomsProps>;

const RoomsGetDiscussionsSchema = {
	type: 'object',
	properties: {
		...roomIdOrNameQueryProperties,
		sort: {
			type: 'string',
			description:
				'A JSON-encoded object that maps room fields to 1 (ascending) or -1 (descending), for example `{"ts":-1}`. The default is `{"fname":1}`, by display name.',
		},
		...paginationQueryProperties,
	},
	anyOf: roomIdOrNameRequired,
	additionalProperties: true,
};

export const isRoomsGetDiscussionsProps = ajvQuery.compile<RoomsGetDiscussionsProps>(RoomsGetDiscussionsSchema);

type RoomsCreateDiscussionProps = {
	prid: IRoom['_id'];
	pmid?: IMessage['_id'];
	t_name: string; // IRoom['fname']
	users?: IUser['username'][];
	encrypted?: boolean;
	reply?: string;
	topic?: string;
};

const RoomsCreateDiscussionSchema = {
	type: 'object',
	properties: {
		prid: {
			type: 'string',
		},
		pmid: {
			type: 'string',
			nullable: true,
		},
		t_name: {
			type: 'string',
			nullable: true,
		},
		topic: {
			type: 'string',
			nullable: true,
		},
		users: {
			type: 'array',
			items: {
				type: 'string',
			},
			nullable: true,
		},
		encrypted: {
			type: 'boolean',
			nullable: true,
		},
		reply: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['prid', 't_name'],
	additionalProperties: false,
};

export const isRoomsCreateDiscussionProps = ajv.compile<RoomsCreateDiscussionProps>(RoomsCreateDiscussionSchema);

type RoomsExportProps = RoomsExportFileProps | RoomsExportEmailProps;

type RoomsExportFileProps = {
	rid: IRoom['_id'];
	type: 'file';
	format: 'html' | 'json';
	dateFrom?: string;
	dateTo?: string;
};

type RoomsExportEmailProps = {
	rid: IRoom['_id'];
	type: 'email';
	toUsers?: IUser['username'][];
	toEmails?: string[];
	additionalEmails?: string;
	subject?: string;
	messages: IMessage['_id'][];
};

const RoomsExportSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				rid: {
					type: 'string',
				},
				type: {
					type: 'string',
					enum: ['file'],
				},
				format: {
					type: 'string',
					enum: ['html', 'json'],
				},
				dateFrom: {
					type: 'string',
					nullable: true,
					format: 'date',
				},
				dateTo: {
					type: 'string',
					nullable: true,
					format: 'date',
				},
			},
			required: ['rid', 'type', 'format'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				rid: {
					type: 'string',
				},
				type: {
					type: 'string',
					enum: ['email'],
				},
				toUsers: {
					type: 'array',
					items: {
						type: 'string',
					},
					nullable: true,
				},
				toEmails: {
					type: 'array',
					items: {
						type: 'string',
					},
					nullable: true,
				},
				additionalEmails: {
					type: 'string',
					nullable: true,
				},
				subject: {
					type: 'string',
					nullable: true,
				},
				messages: {
					type: 'array',
					items: {
						type: 'string',
					},
					minItems: 1,
				},
			},
			required: ['rid', 'type', 'messages'],
			additionalProperties: false,
		},
	],
};

export const isRoomsExportProps = ajv.compile<RoomsExportProps>(RoomsExportSchema);

type AdminRoomType = 'c' | 'd' | 'p' | 'l' | 'discussions' | 'teams';

type RoomsAdminRoomsProps = PaginatedRequest<{
	filter?: string;
	types?: AdminRoomType[];
}>;

const RoomsAdminRoomsSchema = {
	type: 'object',
	properties: {
		filter: {
			type: 'string',
			nullable: true,
		},
		types: {
			type: 'array',
			items: {
				type: 'string',
				enum: ['c', 'd', 'p', 'l', 'discussions', 'teams'],
			},
			nullable: true,
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
		query: {
			type: 'string',
			nullable: true,
		},
	},
	required: [],
	additionalProperties: false,
};

export const isRoomsAdminRoomsProps = ajvQuery.compile<RoomsAdminRoomsProps>(RoomsAdminRoomsSchema);

type RoomsAdminRoomsGetRoomProps = { rid?: string };

const RoomsAdminRoomsGetRoomSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
			nullable: true,
		},
	},
	required: [],
	additionalProperties: false,
};

export const isRoomsAdminRoomsGetRoomProps = ajvQuery.compile<RoomsAdminRoomsGetRoomProps>(RoomsAdminRoomsGetRoomSchema);

type RoomsChangeArchivationStateProps = { rid: string; action?: string };

const RoomsChangeArchivationStateSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
		},
		action: {
			type: 'string',
			nullable: true,
		},
	},
	required: ['rid'],
	additionalProperties: false,
};

export const isRoomsChangeArchivationStateProps = ajv.compile<RoomsChangeArchivationStateProps>(RoomsChangeArchivationStateSchema);

type RoomsSaveRoomSettingsProps = {
	rid: string;
	roomAvatar?: string;
	featured?: boolean;
	roomName?: string;
	roomTopic?: string;
	roomAnnouncement?: string;
	roomDescription?: string;
	roomCustomFields?: Record<string, any>;
	roomType?: IRoom['t'];
	readOnly?: boolean;
	reactWhenReadOnly?: boolean;
	systemMessages?: MessageTypesValues[];
	default?: boolean;
	joinCode?: string;
	encrypted?: boolean;
	favorite?: {
		defaultValue: boolean;
		favorite: boolean;
	};
	retentionEnabled?: boolean;
	retentionMaxAge?: number;
	retentionExcludePinned?: boolean;
	retentionFilesOnly?: boolean;
	retentionIgnoreThreads?: boolean;
	retentionOverrideGlobal?: boolean;
};

const RoomsSaveRoomSettingsSchema = {
	type: 'object',
	properties: {
		rid: {
			type: 'string',
		},
		roomAvatar: {
			type: 'string',
			nullable: true,
		},
		featured: {
			type: 'boolean',
			nullable: true,
		},
		roomName: {
			type: 'string',
			nullable: true,
		},
		roomTopic: {
			type: 'string',
			nullable: true,
		},
		roomAnnouncement: {
			type: 'string',
			nullable: true,
		},
		roomDescription: {
			type: 'string',
			nullable: true,
		},
		roomCustomFields: {
			type: 'object',
			nullable: true,
		},
		roomType: {
			type: 'string',
			nullable: true,
		},
		readOnly: {
			type: 'boolean',
			nullable: true,
		},
		reactWhenReadOnly: {
			type: 'boolean',
			nullable: true,
		},
		systemMessages: {
			type: 'array',
			items: { type: 'string' },
			nullable: true,
		},
		default: {
			type: 'boolean',
			nullable: true,
		},
		joinCode: {
			type: 'string',
			nullable: true,
		},
		encrypted: {
			type: 'boolean',
			nullable: true,
		},
		favorite: {
			type: 'object',
			properties: {
				defaultValue: {
					type: 'boolean',
				},
				favorite: {
					type: 'boolean',
				},
			},
			required: ['defaultValue', 'favorite'],
			nullable: true,
		},
		retentionEnabled: { type: 'boolean', nullable: true },
		retentionMaxAge: { type: 'number', nullable: true },
		retentionExcludePinned: { type: 'boolean', nullable: true },
		retentionFilesOnly: { type: 'boolean', nullable: true },
		retentionIgnoreThreads: { type: 'boolean', nullable: true },
		retentionOverrideGlobal: { type: 'boolean', nullable: true },
	},
	required: ['rid'],
	additionalProperties: false,
};

export const isRoomsSaveRoomSettingsProps = ajv.compile<RoomsSaveRoomSettingsProps>(RoomsSaveRoomSettingsSchema);

type GETRoomsNameExists = {
	roomName: string;
};

const GETRoomsNameExistsSchema = {
	type: 'object',
	properties: {
		roomName: {
			type: 'string',
		},
	},
	required: ['roomName'],
	additionalProperties: false,
};

export const isGETRoomsNameExists = ajvQuery.compile<GETRoomsNameExists>(GETRoomsNameExistsSchema);

type RoomsIsMemberProps = { roomId: string } & ({ username: string } | { userId: string });

const RoomsIsMemberPropsSchema = {
	type: 'object',
	properties: {
		roomId: { type: 'string', minLength: 1 },
		userId: { type: 'string', minLength: 1, description: 'The id of the user to check. Send this or `username`.' },
		username: { type: 'string', minLength: 1, description: 'The username of the user to check. Send this or `userId`.' },
	},
	oneOf: [
		{ type: 'object', required: ['roomId', 'userId'] },
		{ type: 'object', required: ['roomId', 'username'] },
	],
	additionalProperties: false,
};

export const isRoomsIsMemberProps = ajvQuery.compile<RoomsIsMemberProps>(RoomsIsMemberPropsSchema);

export type Notifications = {
	disableNotifications?: string;
	muteGroupMentions?: string;
	hideUnreadStatus?: string;
	desktopNotifications?: string;
	audioNotificationValue?: string;
	mobilePushNotifications?: string;
	emailNotifications?: string;
};

type RoomsMuteUnmuteUser = { userId: string; roomId: string } | { username: string; roomId: string };

const RoomsMuteUnmuteUserSchema = {
	type: 'object',
	oneOf: [
		{
			properties: {
				userId: {
					type: 'string',
					minLength: 1,
				},
				roomId: {
					type: 'string',
					minLength: 1,
				},
			},
			required: ['userId', 'roomId'],
			additionalProperties: false,
		},
		{
			properties: {
				username: {
					type: 'string',
					minLength: 1,
				},
				roomId: {
					type: 'string',
					minLength: 1,
				},
			},
			required: ['username', 'roomId'],
			additionalProperties: false,
		},
	],
};

export const isRoomsMuteUnmuteUserProps = ajv.compile<RoomsMuteUnmuteUser>(RoomsMuteUnmuteUserSchema);

type RoomsBanUserProps = { userId: string; roomId: string } | { username: string; roomId: string };

const RoomsBanUserSchema = {
	type: 'object',
	oneOf: [
		{
			properties: {
				userId: {
					type: 'string',
					minLength: 1,
				},
				roomId: {
					type: 'string',
					minLength: 1,
				},
			},
			required: ['userId', 'roomId'],
			additionalProperties: false,
		},
		{
			properties: {
				username: {
					type: 'string',
					minLength: 1,
				},
				roomId: {
					type: 'string',
					minLength: 1,
				},
			},
			required: ['username', 'roomId'],
			additionalProperties: false,
		},
	],
};

export const isRoomsBanUserProps = ajv.compile<RoomsBanUserProps>(RoomsBanUserSchema);

type RoomsUnbanUserProps = { userId: string; roomId: string } | { username: string; roomId: string };

const RoomsUnbanUserSchema = {
	type: 'object',
	oneOf: [
		{
			properties: {
				userId: {
					type: 'string',
					minLength: 1,
				},
				roomId: {
					type: 'string',
					minLength: 1,
				},
			},
			required: ['userId', 'roomId'],
			additionalProperties: false,
		},
		{
			properties: {
				username: {
					type: 'string',
					minLength: 1,
				},
				roomId: {
					type: 'string',
					minLength: 1,
				},
			},
			required: ['username', 'roomId'],
			additionalProperties: false,
		},
	],
};

export const isRoomsUnbanUserProps = ajv.compile<RoomsUnbanUserProps>(RoomsUnbanUserSchema);

type RoomsBannedUsersProps = { roomId: string; count?: number; offset?: number };

const RoomsBannedUsersSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			minLength: 1,
		},
		...paginationQueryProperties,
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isRoomsBannedUsersProps = ajvQuery.compile<RoomsBannedUsersProps>(RoomsBannedUsersSchema);

export type RoomsImagesProps = {
	roomId: string;
	startingFromId?: string;
	/**
	 * `older` (default): the starting image and the ones uploaded before it, newest first.
	 * `newer`: the images uploaded after the starting image, oldest first.
	 */
	direction?: 'older' | 'newer';
	count?: number;
	offset?: number;
};
const roomsImagesPropsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
		startingFromId: {
			type: 'string',
			nullable: true,
		},
		direction: {
			type: 'string',
			enum: ['older', 'newer'],
			nullable: true,
		},
		...paginationQueryProperties,
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isRoomsImagesProps = ajvQuery.compile<RoomsImagesProps>(roomsImagesPropsSchema);

export type RoomsCleanHistoryProps = {
	roomId: IRoom['_id'];
	latest: string;
	oldest: string;
	inclusive?: boolean;
	excludePinned?: boolean;
	filesOnly?: boolean;
	users?: IUser['username'][];
	limit?: number;
	ignoreDiscussion?: boolean;
	ignoreDiscussionOrigin?: boolean;
	ignoreThreads?: boolean;
};

const roomsCleanHistorySchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
		latest: {
			type: 'string',
		},
		oldest: {
			type: 'string',
		},
		inclusive: {
			type: 'boolean',
		},
		excludePinned: {
			type: 'boolean',
		},
		filesOnly: {
			type: 'boolean',
		},
		users: {
			type: 'array',
			items: {
				type: 'string',
			},
		},
		limit: {
			type: 'number',
		},
		ignoreDiscussion: {
			type: 'boolean',
		},
		ignoreDiscussionOrigin: {
			type: 'boolean',
		},
		ignoreThreads: {
			type: 'boolean',
		},
	},
	required: ['roomId', 'latest', 'oldest'],
	additionalProperties: false,
};

export const isRoomsCleanHistoryProps = ajv.compile<RoomsCleanHistoryProps>(roomsCleanHistorySchema);

type RoomsOpenProps = {
	roomId: string;
};

const roomsOpenSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isRoomsOpenProps = ajv.compile<RoomsOpenProps>(roomsOpenSchema);

export type RoomsJoinProps = { roomId: string; joinCode?: string } | { roomName: string; joinCode?: string };

const roomsJoinSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
					minLength: 1,
				},
				joinCode: {
					type: 'string',
					nullable: true,
				},
			},
			required: ['roomId'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				roomName: {
					type: 'string',
					minLength: 1,
				},
				joinCode: {
					type: 'string',
					nullable: true,
				},
			},
			required: ['roomName'],
			additionalProperties: false,
		},
	],
};

export const isRoomsJoinProps = ajv.compile<RoomsJoinProps>(roomsJoinSchema);

type MembersOrderedByRoleProps = {
	roomId?: IRoom['_id'];
	roomName?: IRoom['name'];
	status?: string[];
	filter?: string;
};

export type RoomsMembersOrderedByRoleProps = PaginatedRequest<MembersOrderedByRoleProps>;

const membersOrderedByRoleRolePropsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
		},
		roomName: {
			type: 'string',
		},
		status: {
			type: 'array',
			items: {
				type: 'string',
			},
			description: 'Keeps only the members with one of these statuses: `online`, `away`, `busy` or `offline`.',
		},
		filter: {
			type: 'string',
			description: 'Keeps only the members whose user search fields, such as username or name, contain this text. The match ignores case.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description:
				'A JSON-encoded object that can set `rolePriority` and `username` to 1 (ascending) or -1 (descending), for example `{"username":-1}`. Other fields are ignored.',
		},
	},
	oneOf: [
		{ type: 'object', required: ['roomId'] },
		{ type: 'object', required: ['roomName'] },
	],
	additionalProperties: false,
};

export const isRoomsMembersOrderedByRoleProps = ajvQuery.compile<RoomsMembersOrderedByRoleProps>(membersOrderedByRoleRolePropsSchema);

type RoomsHideProps = {
	roomId: string;
};

const roomsHideSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			minLength: 1,
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isRoomsHideProps = ajv.compile<RoomsHideProps>(roomsHideSchema);

type RoomsInviteProps = {
	roomId: string;
	action: 'accept' | 'reject';
};

const roomsInvitePropsSchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			minLength: 1,
		},
		action: {
			type: 'string',
			enum: ['accept', 'reject'],
		},
	},
	required: ['roomId', 'action'],
	additionalProperties: false,
};

export const isRoomsInviteProps = ajv.compile<RoomsInviteProps>(roomsInvitePropsSchema);

export type RoomsMediaConfirmProps = {
	description?: string;
	avatar?: string;
	emoji?: string;
	alias?: string;
	groupable?: boolean;
	msg?: string;
	tmid?: string;
	customFields?: string;
	t?: IMessage['t'];
	content?: IE2EEMessage['content'];
	fileName?: string;
	fileContent?: IE2EEMessage['content'];
};

export type RoomsEndpoints = {
	'/v1/rooms.autocomplete.channelAndPrivate': {
		GET: (params: RoomsAutoCompleteChannelAndPrivateProps) => {
			items: IRoom[];
		};
	};

	'/v1/rooms.autocomplete.channelAndPrivate.withPagination': {
		GET: (params: RoomsAutocompleteChannelAndPrivateWithPaginationProps) => {
			items: IRoom[];
			total: number;
		};
	};

	'/v1/rooms.autocomplete.availableForTeams': {
		GET: (params: RoomsAutocompleteAvailableForTeamsProps) => {
			items: RoomAvailableForTeams[];
		};
	};
	'/v1/rooms.autocomplete.adminRooms': {
		GET: (params: RoomsAutocompleteAdminRoomsPayload) => {
			items: IRoom[];
		};
	};

	'/v1/rooms.info': {
		GET: (params: RoomsInfoProps) => {
			room: IRoom | null;
			parent?: Pick<IRoom, '_id' | 'name' | 'fname' | 't' | 'prid' | 'u'>;
			team?: Pick<ITeam, 'name' | 'roomId' | 'type' | '_id'>;
			classificationBanner?: ClassificationBannerPayload;
			abacRequiredAttributes?: string[];
		};
	};

	'/v1/rooms.cleanHistory': {
		POST: (params: RoomsCleanHistoryProps) => { _id: string; count: number };
	};

	'/v1/rooms.createDiscussion': {
		POST: (params: RoomsCreateDiscussionProps) => {
			discussion: IRoom;
		};
	};

	'/v1/rooms.export': {
		POST: (params: RoomsExportProps) => void | { missing: string[] };
	};

	'/v1/rooms.adminRooms': {
		GET: (params: RoomsAdminRoomsProps) => PaginatedResult<{ rooms: Array<Pick<IRoom, RoomAdminFieldsType> & IRoomAbacRedaction> }>;
	};

	'/v1/rooms.adminRooms.getRoom': {
		GET: (params: RoomsAdminRoomsGetRoomProps) => Pick<IRoom, RoomAdminFieldsType> & IRoomAbacRedaction;
	};

	'/v1/rooms.adminRooms.privateRooms': {
		GET: (params: { filter?: string; offset?: number; count?: number; sort?: string }) => {
			rooms: Array<Pick<IRoom, RoomAdminFieldsType> & IRoomAbacRedaction>;
			count: number;
			offset: number;
			total: number;
		};
	};

	'/v1/rooms.saveRoomSettings': {
		POST: (params: RoomsSaveRoomSettingsProps) => { rid: string; success: boolean };
	};

	'/v1/rooms.changeArchivationState': {
		POST: (params: RoomsChangeArchivationStateProps) => void;
	};

	'/v1/rooms.media/:rid': {
		POST: (params: { file: File }) => { file: { _id: string; url?: string } };
	};

	'/v1/rooms.mediaConfirm/:rid/:fileId': {
		POST: (params: RoomsMediaConfirmProps) => {
			message: IMessage | null;
		};
	};

	'/v1/rooms.nameExists': {
		GET: (params: { roomName: string }) => {
			exists: boolean;
		};
	};

	'/v1/rooms.delete': {
		POST: (params: { roomId: string }) => void;
	};

	'/v1/rooms.get': {
		GET: (params: RoomsGetProps) => {
			update: IRoom[];
			remove: IRoom[];
		};
	};

	'/v1/rooms.saveNotification': {
		POST: (params: { roomId: string; notifications: Record<string, string> }) => { success: boolean };
	};

	'/v1/rooms.saveDraft': {
		POST: (params: { rid: IRoom['_id']; draft: string; tmid?: IMessage['_id'] }) => void;
	};

	'/v1/rooms.getDiscussions': {
		GET: (params: RoomsGetDiscussionsProps) => PaginatedResult<{
			discussions: IRoom[];
		}>;
	};

	'/v1/rooms.isMember': {
		GET: (params: RoomsIsMemberProps) => { isMember: boolean };
	};

	'/v1/rooms.muteUser': {
		POST: (params: RoomsMuteUnmuteUser) => void;
	};

	'/v1/rooms.unmuteUser': {
		POST: (params: RoomsMuteUnmuteUser) => void;
	};

	'/v1/rooms.banUser': {
		POST: (params: RoomsBanUserProps) => void;
	};

	'/v1/rooms.unbanUser': {
		POST: (params: RoomsUnbanUserProps) => void;
	};

	'/v1/rooms.bannedUsers': {
		GET: (params: RoomsBannedUsersProps) => {
			success: true;
			bannedUsers: RequiredField<Pick<IUser, '_id' | 'username' | 'name'>, '_id' | 'username'>[];
			count: number;
			offset: number;
			total: number;
		};
	};

	'/v1/rooms.images': {
		GET: (params: RoomsImagesProps) => PaginatedResult<{
			files: IUpload[];
		}>;
	};

	'/v1/rooms.open': {
		POST: (params: RoomsOpenProps) => void;
	};

	'/v1/rooms.join': {
		POST: (params: RoomsJoinProps) => {
			room: IRoom;
		};
	};

	'/v1/rooms.membersOrderedByRole': {
		GET: (params: RoomsMembersOrderedByRoleProps) => PaginatedResult<{
			members: (IUser & { subscription: Pick<ISubscription, '_id' | 'status' | 'ts' | 'roles'> })[];
		}>;
	};

	'/v1/rooms.hide': {
		POST: (params: RoomsHideProps) => void;
	};

	'/v1/rooms.roles': {
		GET: (params: { rid: string }) => {
			roles: { rid: IRoom['_id']; u: { _id: string; username: string; name?: string }; roles: string[] }[];
		};
	};

	'/v1/rooms.invite': {
		POST: (params: RoomsInviteProps) => void;
	};

	'/v1/rooms.favorite': {
		POST: (params: { roomId: string; favorite: boolean } | { roomName: string; favorite: boolean }) => void;
	};

	'/v1/rooms.leave': {
		POST: (params: { roomId: string } | { roomName: string }) => void;
	};

	'/v1/rooms.history': {
		GET: (params: RoomsHistoryProps) => {
			messages: IMessage[];
			cursor: { next: string | null; previous: string | null };
			firstUnread?: IMessage;
			unreadNotLoaded?: number;
		};
	};
};

export type RoomsHistoryProps = {
	roomId: IRoom['_id'];
	next?: string;
	previous?: string;
	aroundId?: IMessage['_id'];
	lastSeen?: string;
	count?: number;
	showThreadMessages?: boolean;
};

const RoomsHistorySchema = {
	type: 'object',
	properties: {
		roomId: {
			type: 'string',
			minLength: 1,
		},
		next: {
			type: 'string',
			nullable: true,
		},
		previous: {
			type: 'string',
			nullable: true,
		},
		aroundId: {
			type: 'string',
			minLength: 1,
			nullable: true,
		},
		lastSeen: {
			type: 'string',
			format: 'iso-date-time',
			nullable: true,
		},
		count: {
			type: 'integer',
			minimum: 1,
			nullable: true,
		},
		showThreadMessages: {
			type: 'boolean',
			nullable: true,
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isRoomsHistoryProps = ajvQuery.compile<RoomsHistoryProps>(RoomsHistorySchema);
