import type { IRoom } from '@rocket.chat/core-typings';

import { ajv, ajvQuery } from './Ajv.js';

type AISearch = {
	query: string;
	intelligentCount?: number;
	rid?: string;
	rids?: string;
	roomNames?: string;
	fromUsername?: string;
	fromUsernames?: string;
	startDate?: string;
	endDate?: string;
	searchType?: 'semantic' | 'keyword' | 'hybrid';
};

const searchDateBoundSchema = (description: string) => ({
	description,
	anyOf: [
		{ type: 'string', format: 'date-time' },
		{ type: 'string', format: 'date' },
		{ type: 'string', maxLength: 0 },
	],
});

const AISearchSchema = {
	type: 'object',
	properties: {
		query: {
			type: 'string',
			minLength: 1,
			pattern: '\\S',
			maxLength: 500,
			description: 'What to look for: a natural-language question or exact terms.',
		},
		intelligentCount: {
			type: 'number',
			description: 'Maximum number of results. The default is 5, and values outside 1 to 50 are clamped to that range.',
		},
		rid: {
			type: 'string',
			maxLength: 256,
			description:
				'Restricts the search to this room id. Combines with `rids` and `roomNames` as a union. Only rooms the caller is a member of are searched, and with no room filter all of them are.',
		},
		rids: {
			type: 'string',
			maxLength: 4096,
			description:
				'Comma-separated room ids to restrict the search to. Only the first 25 are used. Combines with `rid` and `roomNames` as a union.',
		},
		roomNames: {
			type: 'string',
			maxLength: 4096,
			description:
				'Comma-separated room names to restrict the search to. Only the first 25 are used. Combines with `rid` and `rids` as a union.',
		},
		fromUsername: {
			type: 'string',
			maxLength: 256,
			description:
				'Restricts the search to messages sent by this username. A leading `@` is accepted. Combines with `fromUsernames` as a union.',
		},
		fromUsernames: {
			type: 'string',
			maxLength: 4096,
			description:
				'Comma-separated usernames whose messages to search. Only the first 25 are used, and a leading `@` is accepted. Combines with `fromUsername` as a union.',
		},
		startDate: searchDateBoundSchema(
			'Earliest message time, inclusive, as an ISO 8601 date-time such as `2026-01-31T00:00:00Z`. A plain date such as `2026-01-31` means midnight UTC at the start of that day.',
		),
		endDate: searchDateBoundSchema(
			'Latest message time, inclusive, as an ISO 8601 date-time such as `2026-01-31T23:59:59Z`. A plain date such as `2026-01-31` means midnight UTC at the start of that day, so it leaves that day out.',
		),
		searchType: {
			type: 'string',
			enum: ['semantic', 'keyword', 'hybrid'],
			description:
				'`semantic` matches by meaning only and `keyword` matches exact terms only. `hybrid`, or no value, uses the balance the workspace configured.',
		},
	},
	required: ['query'],
	additionalProperties: false,
};

export const isAISearchProps = ajvQuery.compile<AISearch>(AISearchSchema);

export type SearchAnswer = {
	query: string;
	messages: {
		_id: string;
		score?: number;
	}[];
};

const SearchAnswerSchema = {
	type: 'object',
	properties: {
		query: {
			type: 'string',
			minLength: 1,
			pattern: '\\S',
			maxLength: 500,
			description: 'The question to answer.',
		},
		messages: {
			type: 'array',
			description: 'The messages to answer from. The caller must have access to every one, or the request fails.',
			minItems: 1,
			maxItems: 20,
			items: {
				type: 'object',
				properties: {
					_id: { type: 'string', minLength: 1, maxLength: 128, description: 'The `_id` of an `ai.search` result.' },
					score: { type: 'number', minimum: 0, maximum: 1, description: 'The `score` of that `ai.search` result, when it had one.' },
				},
				required: ['_id'],
				additionalProperties: false,
			},
		},
	},
	required: ['query', 'messages'],
	additionalProperties: false,
};

export const isSearchAnswerProps = ajv.compile<SearchAnswer>(SearchAnswerSchema);

export type AISearchResult = {
	_id: string;
	rid?: string;
	msgId?: string;
	text: string;
	score?: number;
	ts?: string;
	u?: { username: string; name?: string };
	room?: Pick<IRoom, '_id' | 't' | 'name' | 'fname'>;
};

export type AISearchEndpoints = {
	'/v1/ai.search': {
		GET: (params: AISearch) => {
			intelligent: AISearchResult[];
			meta: {
				intelligentSearchEnabled: boolean;
				intelligentSearchConfigured: boolean;
				answerGenerationConfigured: boolean;
			};
		};
	};
	'/v1/ai.search.answer': {
		POST: (params: SearchAnswer) => {
			answer: string;
			provider: { name: string; model: string };
		};
	};
	'/v1/ai.llm.models': {
		GET: () => { data: { key: string; label: string }[] };
	};
};
