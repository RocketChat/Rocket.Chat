import type { ICustomEmojiDescriptor, IEmojiCustom, RocketChatRecordDeleted } from '@rocket.chat/core-typings';
import type { WithId } from 'mongodb';

import type { PaginatedRequest } from '../helpers/PaginatedRequest.js';
import { ajv, ajvQuery } from './Ajv.js';

type emojiCustomDeleteProps = {
	emojiId: ICustomEmojiDescriptor['_id'];
};

const emojiCustomDeletePropsSchema = {
	type: 'object',
	properties: {
		emojiId: {
			type: 'string',
		},
	},
	required: ['emojiId'],
	additionalProperties: false,
};

export const isEmojiCustomDelete = ajv.compile<emojiCustomDeleteProps>(emojiCustomDeletePropsSchema);

type emojiCustomList = { updatedSince?: string; _updatedAt?: string; _id?: string };

const emojiCustomListSchema = {
	type: 'object',
	properties: {
		updatedSince: {
			type: 'string',
			nullable: true,
			description:
				'Date since the emojis were updated. Format: ISO string. When you provide the `updatedSince` query parameter in the URL then the `update` and `remove` in the response will contain only those updated and removed since this date and time.',
		},
		_updatedAt: {
			type: 'string',
			description: 'Only returns emojis updated after this ISO 8601 date and time.',
		},
		_id: {
			type: 'string',
			description: 'Filter list by custom emoji id.',
		},
	},
	required: [],
	additionalProperties: false,
};

export const isEmojiCustomList = ajvQuery.compile<emojiCustomList>(emojiCustomListSchema);

// Public mirror of the implementation-derived routes (apps/meteor/server/api/v1/emoji-custom.ts,
// `ExtractRoutesFromAPI<typeof emojiCustomCreateEndpoints>`). Kept identical so the two declarations
// merge without TS2320, and so SDK/external consumers that don't compile apps/meteor keep these routes.
export type EmojiCustomEndpoints = {
	'/v1/emoji-custom.list': {
		GET: (params: emojiCustomList) => {
			emojis: { update: IEmojiCustom[]; remove: WithId<RocketChatRecordDeleted<IEmojiCustom>>[] };
		};
	};
	'/v1/emoji-custom.all': {
		GET: (params: PaginatedRequest<{ name?: string }, 'name'>) => {
			emojis: IEmojiCustom[];
			count: number;
			offset: number;
			total: number;
		};
	};
	'/v1/emoji-custom.create': {
		POST: (params?: never) => void;
	};
	'/v1/emoji-custom.update': {
		POST: (params?: never) => void;
	};
	'/v1/emoji-custom.delete': {
		POST: (params: { emojiId: string }) => void;
	};
};
