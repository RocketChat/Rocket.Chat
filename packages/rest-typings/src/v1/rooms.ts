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

import type { PaginatedRequest } from '../helpers/PaginatedRequest';
import type { PaginatedResult } from '../helpers/PaginatedResult';
import { ajv, ajvQuery } from './Ajv';
import { paginationQueryProperties } from './pagination';

type RoomsAutoCompleteChannelAndPrivateProps = { selector: string };

const RoomsAutoCompleteChannelAndPrivateSchema = {
	type: 'object',
	properties: {
		selector: {
			type: 'string',
			description: 'The term to be completed. It only applies to room name.',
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
			description: 'The search term to be completed. It only applies to the room name.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		query: {
			type: 'string',
			nullable: true,
			description: 'Accepted for compatibility; not used by this endpoint.',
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
			description: 'The name of the room',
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
			description: 'The term to be completed. It applies to room name and display name.',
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

const RoomsInfoSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				roomId: {
					type: 'string',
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
				},
			},
			required: ['roomName'],
			additionalProperties: false,
		},
	],
};

export const isRoomsInfoProps = ajv.compile<RoomsInfoProps>(RoomsInfoSchema);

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
			description: 'The rooms name',
		},
		types: {
			type: 'array',
			items: {
				type: 'string',
				enum: ['c', 'd', 'p', 'l', 'discussions', 'teams'],
			},
			nullable: true,
			description: `The room types. The possible room types are:
 - \`d\`: Direct messages
 - \`c\`: Public channel
 - \`p\`: Private channel
 - \`discussions\`: Team or channel discussions
 - \`teams\`: Workspace teams
 - \`l\`: Livechat
 - \`v\`: Omnichannel VoIP rooms`,
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description: `Sort the channels in ascending (\`1\`) or descending (\`-1\`) order. The value must be entered as a JSON object. The options are as follows:
 * \`ts\`: Sort by creation timestamp. For example, \`sort={"ts":-1}\`
 * \`usersCount\`: Sort by number of users. For example, \`sort={"usersCount":1}\`
 * \`name\`: Sort by the room name. For example, \`sort={"name":1}\``,
		},
		query: {
			type: 'string',
			nullable: true,
			description: 'Accepted for compatibility; not used by this endpoint.',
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
			description: 'The room ID.',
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
			description: 'Enter the room name that you want to check.',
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
		roomId: { type: 'string', minLength: 1, description: 'Enter the room ID in which you want to check for the user.' },
		userId: {
			type: 'string',
			minLength: 1,
			description:
				'Enter the user ID that you want to check. Alternatively, you can use the `username` parameter and provide the user name instead of the user ID.',
		},
		username: { type: 'string', minLength: 1, description: 'Username of the user to check; an alternative to `userId`.' },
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

type RoomsGetDiscussionsProps = PaginatedRequest<BaseRoomsProps>;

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
			description: 'ID of the room whose banned users are listed.',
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
			description: 'The room ID.',
		},
		startingFromId: {
			type: 'string',
			nullable: true,
			description: 'Filter images using the file ID.',
		},
		direction: {
			type: 'string',
			enum: ['older', 'newer'],
			nullable: true,
			description:
				'`older` (default) returns the starting image and the ones uploaded before it, newest first; `newer` returns the images uploaded after the starting image, oldest first.',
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
			description: 'Enter the room ID.',
		},
		roomName: {
			type: 'string',
			description: 'Instead of using the room ID, you can enter the room name.',
		},
		status: {
			type: 'array',
			items: {
				type: 'string',
			},
			description: 'Enter the user status for which you want the results. For example, `online`, `away`, `offline`.',
		},
		filter: {
			type: 'string',
			description: 'Filter the results by using the text that you want to view.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			description: `Sort the rooms in ascending (\`1\`) or descending (\`-1\`) order. The value must be entered as a JSON string. The options are as follows:
 * \`rolePriority\`: Sort by priority of role (\`Owners\` > \`Moderators\` > all other members). For example, \`sort={"rolePriority":-1}\`
 * \`username\`: Sort by usernames. For example, \`sort={"username":-1}\``,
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

export type RoomsMediaConfirmGroupProps = Pick<RoomsMediaConfirmProps, 'msg' | 'tmid' | 't' | 'content'> & {
	mediaGroupType: NonNullable<IMessage['mediaGroupType']>;
	files: (Pick<RoomsMediaConfirmProps, 'description' | 'content' | 'fileName' | 'fileContent'> & { _id: IUpload['_id'] })[];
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

	'/v1/rooms.mediaConfirmGroup/:rid': {
		POST: (params: RoomsMediaConfirmGroupProps) => {
			message: IMessage;
			files: IMessage[];
		};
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
		GET: (params: { updatedSince: string }) => {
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
			files: (IUpload & { mid?: IMessage['_id'] })[];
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
			description: 'The room ID. You must have access to the room.',
		},
		next: {
			type: 'string',
			nullable: true,
			description:
				'The `cursor.next` value from a previous response. Returns the messages newer than that position. If `cursor.next` is `null`, there are no newer messages. Cannot be combined with `previous` or `aroundId`.',
		},
		previous: {
			type: 'string',
			nullable: true,
			description:
				'The `cursor.previous` value from a previous response. Returns the messages older than that position. If `cursor.previous` is `null`, there are no older messages. Cannot be combined with `next` or `aroundId`.',
		},
		aroundId: {
			type: 'string',
			minLength: 1,
			nullable: true,
			description:
				'The ID of a message in the room. It loads messages centered around that message, including the message itself. Use it to jump to a specific message, such as a quoted message or a search result. Cannot be combined with `next` or `previous`.',
		},
		lastSeen: {
			type: 'string',
			format: 'iso-date-time',
			nullable: true,
			description:
				"An ISO 8601 date-time for the user's last-read position. It does not limit the returned messages. When the oldest returned message is newer than this value, the response includes `firstUnread` and `unreadNotLoaded`.",
		},
		count: {
			type: 'integer',
			minimum: 1,
			nullable: true,
			description:
				'The number of messages to return. The default is 20. The value is capped by the **Max Record Amount** (`API_Upper_Count_Limit`) setting.',
		},
		showThreadMessages: {
			type: 'boolean',
			nullable: true,
			description: 'Whether to include thread replies that were not also sent to the room. The default is `true`.',
		},
	},
	required: ['roomId'],
	additionalProperties: false,
};

export const isRoomsHistoryProps = ajvQuery.compile<RoomsHistoryProps>(RoomsHistorySchema);
