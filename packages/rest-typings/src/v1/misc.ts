import type { IRoom, IUser } from '@rocket.chat/core-typings';

import type { PaginatedRequest } from '../helpers/PaginatedRequest.js';
import { ajv, ajvQuery } from './Ajv.js';
import { paginationQueryProperties } from './pagination.js';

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
			description: 'Can either be `online`, `user`, `channel`',
		},
		icon: {
			type: 'string',
			enum: ['true', 'false'],
			nullable: true,
			description: 'Set to `false` to hide the icon; `name` must then be non-empty.',
		},
		channel: {
			type: 'string',
			description: 'Name of the channel',
		},
		name: {
			type: 'string',
			description: 'Name to show',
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
			description: "The term to be searched. Supports '#' for channels and '@' for users",
		},
		usernames: {
			type: 'string',
			nullable: true,
			description: 'Comma-separated list of usernames to exclude from the user results.',
		},
		type: {
			type: 'string',
			nullable: true,
			description: 'Restricts the search to a single result type. Accepts `users` or `rooms`.',
		},
		rid: {
			type: 'string',
			nullable: true,
			description: 'The room ID to scope the user search to a specific room.',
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
			description: 'The search term to be filtered',
		},
		type: {
			type: 'string',
			nullable: true,
			description: `It can be \`channels\` or \`users\`.
When \`type\` is users you can send an additional workspace field, that can be local (default) or all. Workspace=all will work only if <a href="https://docs.rocket.chat/use-rocket.chat/rocket.chat-federation" target="_blank">federation</a> is enabled.`,
		},
		workspace: {
			type: 'string',
			nullable: true,
			description: 'It can be `local` or `all`( if federation is enabled). It is `local` by default.',
		},
		...paginationQueryProperties,
		sort: {
			type: 'string',
			nullable: true,
			description:
				'List of fields to order by, and in which direction. This is a JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, {"value": -1, "_id": 1}. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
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
