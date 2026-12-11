import type { XmppRemoteRoom, XmppUserSearchField } from '@rocket.chat/core-services';
import { ajv, ajvQuery } from '@rocket.chat/rest-typings';

/** Longest address a user may type: a bare JID is at most three parts of 1023 bytes (RFC 7622 section 3.1) */
const MAX_ADDRESS_LENGTH = 3071;
const MAX_SEARCH_FIELDS = 20;
const MAX_FIELD_VALUE_LENGTH = 256;

const Address = { type: 'string', minLength: 1, maxLength: MAX_ADDRESS_LENGTH };

export const POSTXmppRoomsJoinBodySchema = ajv.compile<{ roomJid: string; password?: string }>({
	type: 'object',
	properties: { roomJid: Address, password: { type: 'string', minLength: 1, maxLength: 256 } },
	required: ['roomJid'],
	additionalProperties: false,
});

export const POSTXmppRoomsJoinResponseSchema = ajv.compile<{ rid: string; name: string; alreadyMember: boolean }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		rid: { type: 'string' },
		name: { type: 'string' },
		alreadyMember: { type: 'boolean' },
	},
	required: ['rid', 'name', 'alreadyMember'],
	additionalProperties: false,
});

export const GETXmppRoomsBrowseQuerySchema = ajvQuery.compile<{ service: string; after?: string }>({
	type: 'object',
	properties: {
		service: Address,
		after: { type: 'string', minLength: 1, maxLength: MAX_ADDRESS_LENGTH },
	},
	required: ['service'],
	additionalProperties: false,
});

const RemoteRoom = {
	type: 'object',
	properties: {
		jid: { type: 'string' },
		name: { type: 'string' },
		description: { type: 'string' },
		occupants: { type: 'integer', minimum: 0 },
		membersOnly: { type: 'boolean' },
		passwordProtected: { type: 'boolean' },
		moderated: { type: 'boolean' },
		joined: {
			type: 'object',
			properties: { rid: { type: 'string' }, name: { type: 'string' } },
			required: ['rid', 'name'],
			additionalProperties: false,
		},
	},
	required: ['jid'],
	additionalProperties: false,
};

export const GETXmppRoomsBrowseResponseSchema = ajv.compile<{
	service: string;
	rooms: XmppRemoteRoom[];
	next?: string;
	truncated: boolean;
}>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		service: { type: 'string' },
		rooms: { type: 'array', items: RemoteRoom },
		next: { type: 'string' },
		truncated: { type: 'boolean' },
	},
	required: ['service', 'rooms', 'truncated'],
	additionalProperties: false,
});

export const GETXmppUsersSearchFormQuerySchema = ajvQuery.compile<{ server: string }>({
	type: 'object',
	properties: { server: Address },
	required: ['server'],
	additionalProperties: false,
});

export const GETXmppUsersSearchFormResponseSchema = ajv.compile<{ service: string; instructions?: string; fields: XmppUserSearchField[] }>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		service: { type: 'string' },
		instructions: { type: 'string' },
		fields: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					var: { type: 'string' },
					label: { type: 'string' },
					type: { type: 'string' },
					required: { type: 'boolean' },
				},
				required: ['var', 'type', 'required'],
				additionalProperties: false,
			},
		},
	},
	required: ['service', 'fields'],
	additionalProperties: false,
});

export const POSTXmppUsersSearchBodySchema = ajv.compile<{ server: string; fields: Record<string, string> }>({
	type: 'object',
	properties: {
		server: Address,
		fields: {
			type: 'object',
			maxProperties: MAX_SEARCH_FIELDS,
			additionalProperties: { type: 'string', maxLength: MAX_FIELD_VALUE_LENGTH },
		},
	},
	required: ['server', 'fields'],
	additionalProperties: false,
});

export const POSTXmppUsersSearchResponseSchema = ajv.compile<{
	service: string;
	columns: Array<{ var: string; label?: string }>;
	users: Array<{ jid: string; fields: Record<string, string> }>;
}>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		service: { type: 'string' },
		columns: {
			type: 'array',
			items: {
				type: 'object',
				properties: { var: { type: 'string' }, label: { type: 'string' } },
				required: ['var'],
				additionalProperties: false,
			},
		},
		users: {
			type: 'array',
			items: {
				type: 'object',
				properties: {
					jid: { type: 'string' },
					fields: { type: 'object', additionalProperties: { type: 'string' } },
				},
				required: ['jid', 'fields'],
				additionalProperties: false,
			},
		},
	},
	required: ['service', 'columns', 'users'],
	additionalProperties: false,
});
