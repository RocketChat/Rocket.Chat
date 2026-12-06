import type { IRoom, IUser } from '@rocket.chat/core-typings';

import { ajv, ajvQuery } from './Ajv';
import { paginationQueryProperties } from './pagination';
import type { PaginatedRequest } from '../helpers/PaginatedRequest';

type ShieldSvg = {
	type?: string;
	icon?: 'true' | 'false';
	channel: string;
	name: string;
	userId?: string;
	username?: string;
	user?: string;
};

const ShieldSvgSchema = {
	type: 'object',
	properties: {
		type: {
			type: 'string',
			nullable: true,
		},
		icon: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
		},
		channel: {
			type: 'string',
		},
		name: {
			type: 'string',
		},
	},
	required: ['name', 'channel'],
	additionalProperties: false,
};

export const isShieldSvgProps = ajv.compile<ShieldSvg>(ShieldSvgSchema);

type SpotlightType = {
	users?: boolean;
	mentions?: boolean;
	rooms?: boolean;
	includeFederatedRooms?: boolean;
};

type Spotlight = {
	query: string;
	usernames?: string;
	type?: string;
	rid?: string;
};

const SpotlightSchema = {
	type: 'object',
	properties: {
		query: {
			type: 'string',
			description:
				'The text to search for. A leading `#` searches only rooms, and a leading `@` searches only users. The match ignores case.',
		},
		usernames: {
			type: 'string',
			nullable: true,
			description: 'A comma-separated list of usernames to leave out of the user results.',
		},
		type: {
			type: 'string',
			nullable: true,
			description:
				'A JSON-encoded object with the boolean flags `users`, `rooms`, `mentions` and `includeFederatedRooms`, for example `{"users":true,"rooms":false}`. A flag left out counts as false. `mentions` also returns teams that can be mentioned. When `type` is omitted, users and rooms are searched.',
		},
		rid: {
			type: 'string',
			nullable: true,
			description: 'A room id. When set, the members of this room come first in the user results.',
		},
	},
	required: ['query'],
	additionalProperties: false,
};

export const isSpotlightProps = ajvQuery.compile<Spotlight>(SpotlightSchema);

const parseSpotlightUsernames = (usernames?: string): string[] | undefined =>
	usernames ? usernames.split(',').filter(Boolean) : undefined;
const parseSpotlightType = (raw?: string): SpotlightType | undefined => {
	if (!raw) return undefined;
	try {
		const parsed = JSON.parse(raw) as SpotlightType;
		return parsed && typeof parsed === 'object' ? parsed : undefined;
	} catch {
		return undefined;
	}
};

export { parseSpotlightUsernames, parseSpotlightType };
export type { SpotlightType };

type Directory = PaginatedRequest<{
	text: string;
	type: string;
	workspace: string;
}>;

const DirectorySchema = {
	type: 'object',
	properties: {
		text: {
			type: 'string',
			nullable: true,
		},
		type: {
			type: 'string',
			nullable: true,
		},
		workspace: {
			type: 'string',
			nullable: true,
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
		},
	},
	required: [],
	additionalProperties: false,
};

export const isDirectoryProps = ajvQuery.compile<Directory>(DirectorySchema);

type MethodCall = { method: string; params: unknown[]; id: string; msg: 'string' };

const MethodCallSchema = {
	type: 'object',
	properties: {
		method: {
			type: 'string',
		},
		params: {
			type: 'array',
		},
		id: {
			type: 'string',
		},
		msg: {
			type: 'string',
			enum: ['method'],
		},
	},
	required: ['method', 'params', 'id', 'msg'],
	additionalProperties: false,
};

export const isMethodCallProps = ajv.compile<MethodCall>(MethodCallSchema);

export const isMeteorCall = ajv.compile<{
	message: string;
}>({
	type: 'object',
	properties: {
		message: {
			type: 'string',
		},
	},
	required: ['message'],
	additionalProperties: false,
});

type MethodCallAnon = { method: string; params: unknown[]; id: string; msg: 'method' };

const MethodCallAnonSchema = {
	type: 'object',
	properties: {
		method: {
			type: 'string',
		},
		params: {
			type: 'array',
		},
		id: {
			type: 'string',
		},
		msg: {
			type: 'string',
			enum: ['method'],
		},
	},
	required: ['method', 'params', 'id', 'msg'],
	additionalProperties: false,
};

export const isMethodCallAnonProps = ajv.compile<MethodCallAnon>(MethodCallAnonSchema);

type Fingerprint = { setDeploymentAs: 'new-workspace' | 'updated-configuration' };

const FingerprintSchema = {
	type: 'object',
	properties: {
		setDeploymentAs: {
			type: 'string',
			enum: ['new-workspace', 'updated-configuration'],
		},
	},
	required: ['setDeploymentAs'],
	additionalProperties: false,
};

export const isFingerprintProps = ajv.compile<Fingerprint>(FingerprintSchema);

export type MiscEndpoints = {
	'/v1/shield.svg': {
		GET: (params: ShieldSvg) => {
			svg: string;
		};
	};

	'/v1/spotlight': {
		GET: (params: Spotlight) => {
			users: (Pick<Required<IUser>, 'name' | '_id' | 'username'> &
				Partial<Pick<IUser, 'status' | 'statusText' | 'avatarETag'>> & { nickname?: string; outside?: boolean })[];
			rooms: (Pick<Required<IRoom>, 't' | 'name' | 'lastMessage' | '_id'> & { uids?: string[]; usernames?: string[]; fname?: string })[];
		};
	};

	'/v1/pw.getPolicy': {
		GET: () => {
			enabled: boolean;
			policy: [name: string, value?: Record<string, number | boolean>][];
		};
	};

	'/v1/method.call/:method': {
		POST: (params: { message: string }) => {
			message: string;
		};
	};

	'/v1/method.callAnon/:method': {
		POST: (params: { message: string }) => {
			message: string;
		};
	};

	'/v1/fingerprint': {
		POST: (params: Fingerprint) => {
			success: boolean;
		};
	};

	'/v1/smtp.check': {
		GET: () => {
			isSMTPConfigured: boolean;
		};
	};
};
