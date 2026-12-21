import { CallHistory as CallHistoryService } from '@rocket.chat/core-services';
import type { CallHistoryItem, CallHistoryItemState, IMediaCall } from '@rocket.chat/core-typings';
import { CallHistory, MediaCalls } from '@rocket.chat/models';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	paginatedResponseProperties,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { ensureArray } from '../../../lib/utils/arrayUtils';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { getPaginationItems } from '../lib/getPaginationItems';

type CallHistoryList = PaginatedRequest<{
	filter?: string;
	direction?: CallHistoryItem['direction'];
	state?: CallHistoryItemState[];
}>;

const CallHistoryListSchema = {
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: {
			type: 'string',
		},
		filter: {
			type: 'string',
		},
		direction: {
			type: 'string',
			enum: ['inbound', 'outbound'],
		},
		state: {
			type: 'array',
			items: {
				$ref: '#/components/schemas/CallHistoryItemState',
			},
		},
	},
	required: [],
	additionalProperties: false,
};

export const isCallHistoryListProps = ajvQuery.compile<CallHistoryList>(CallHistoryListSchema);

const callHistoryListEndpoints = API.v1.get(
	'call-history.list',
	{
		summary: 'List Call History',
		tags: ['Call History'],
		parameterDescriptions: {
			direction: 'Only returns calls in this direction, `inbound` or `outbound`.',
			filter: 'Search term used to filter the call history entries.',
			sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"ts": -1}`.',
			state: 'Only returns calls whose state is one of the given values.',
		},
		response: {
			200: ajv.compile<
				PaginatedResult<{
					items: CallHistoryItem[];
				}>
			>({
				additionalProperties: false,
				type: 'object',
				properties: {
					...paginatedResponseProperties,
					success: {
						type: 'boolean',
						description: 'Indicates if the request was successful.',
					},
					items: {
						type: 'array',
						items: {
							$ref: '#/components/schemas/CallHistoryItem',
						},
					},
				},
				required: ['count', 'offset', 'total', 'items', 'success'],
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
		query: isCallHistoryListProps,
		authRequired: true,
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		const { direction, state, filter } = this.queryParams;

		const searchTerm = typeof filter === 'string' && filter.trim();

		const { items, total } = await CallHistoryService.search(
			this.userId,
			{
				...(searchTerm && { searchTerm }),
				...(direction && { direction }),
				...(state && { inStates: ensureArray(state) }),
			},
			{ count, offset, sort },
		);

		return API.v1.success({
			items,
			count: items.length,
			offset,
			total,
		});
	},
);

type CallHistoryListEndpoints = ExtractRoutesFromAPI<typeof callHistoryListEndpoints>;

type CallHistoryInfo = { historyId: string } | { callId: string };

const CallHistoryInfoSchema = {
	oneOf: [
		{
			type: 'object',
			properties: {
				historyId: {
					type: 'string',
					nullable: false,
				},
			},
			required: ['historyId'],
			additionalProperties: false,
		},
		{
			type: 'object',
			properties: {
				callId: {
					type: 'string',
					nullable: false,
				},
			},
			required: ['callId'],
			additionalProperties: false,
		},
	],
};

export const isCallHistoryInfoProps = ajvQuery.compile<CallHistoryInfo>(CallHistoryInfoSchema);

const callHistoryInfoEndpoints = API.v1.get(
	'call-history.info',
	{
		summary: 'Get a Call History Entry',
		tags: ['Call History'],
		parameterDescriptions: {
			callId: 'ID of the call whose history entry is returned; an alternative to `historyId`.',
			historyId: 'ID of the call history entry to return; an alternative to `callId`.',
		},
		response: {
			200: ajv.compile<{
				item: CallHistoryItem;
				call?: IMediaCall;
			}>({
				additionalProperties: false,
				type: 'object',
				properties: {
					item: {
						$ref: '#/components/schemas/CallHistoryItem',
						description: 'The requested call history item.',
					},
					call: {
						type: 'object',
						$ref: '#/components/schemas/IMediaCall',
						description: 'The call information for the requested call history item.',
						nullable: true,
					},
					success: {
						type: 'boolean',
						description: 'Indicates if the request was successful.',
					},
				},
				required: ['item', 'success'],
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
			404: validateNotFoundErrorResponse,
		},
		query: isCallHistoryInfoProps,
		authRequired: true,
	},
	async function action() {
		const { historyId, callId } = this.queryParams as Record<string, never> & typeof this.queryParams;

		if (!historyId && !callId) {
			return API.v1.failure();
		}

		const item = await (historyId
			? CallHistory.findOneByIdAndUid(historyId, this.userId)
			: CallHistory.findOneByCallIdAndUid(callId, this.userId));

		if (!item) {
			return API.v1.notFound();
		}

		if (item.type === 'media-call' && item.callId) {
			const call = await MediaCalls.findOneById(item.callId);
			if (call) {
				return API.v1.success({
					item,
					call,
				});
			}
		}

		return API.v1.success({ item });
	},
);

type CallHistoryInfoEndpoints = ExtractRoutesFromAPI<typeof callHistoryInfoEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends CallHistoryListEndpoints {}

	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends CallHistoryInfoEndpoints {}
}
