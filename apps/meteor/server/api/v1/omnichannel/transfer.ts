import type { IOmnichannelSystemMessage } from '@rocket.chat/core-typings';
import { LivechatRooms } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';

import { API } from '../..';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { getPaginationItems } from '../../lib/getPaginationItems';
import { findLivechatTransferHistory } from './lib/transfer';

const isLivechatTransferHistoryProps = ajvQuery.compile<PaginatedRequest>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true },
	},
	additionalProperties: false,
});

const livechatTransferHistoryEndpoints = API.v1.get(
	'livechat/transfer.history/:rid',
	{
		summary: 'Get Department Transfer History',
		tags: ['Omnichannel Rooms'],
		description: `Retrieve the conversation transfer history from one department to another.
Permission required: \`view-livechat-rooms\``,
		examples: {
			query: {
				count: 25,
				offset: 50,
			},
			response: {
				200: {
					'Success Example': {
						value: {
							history: [{}],
							count: 0,
							offset: 0,
							data: {
								history: [
									{
										transferredBy: {
											_id: 'string',
											username: 'string',
											name: 'string',
											type: 'string',
										},
										ts: 'string',
										scope: 'string',
										previousDepartment: 'string',
										nextDepartment: {
											_id: 'string',
											name: 'string',
										},
									},
								],
								count: 0,
								offset: 0,
								total: 0,
								success: true,
							},
							total: 0,
							success: true,
						},
					},
				},
			},
		},
		parameterDescriptions: {
			rid: 'The room ID',
			count:
				'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			offset:
				'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			sort: 'List of fields to order by, and in which direction. JSON object, with properties listed in desired order, with values of 1 for ascending, or -1 for descending. For example, sort = `{"value": -1, "_id": 1}`. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
		},
		authRequired: true,
		permissionsRequired: ['view-livechat-rooms'],
		query: isLivechatTransferHistoryProps,
		response: {
			200: ajv.compile<PaginatedResult<{ history: IOmnichannelSystemMessage['transferData'][] }>>({
				type: 'object',
				properties: {
					history: { type: 'array', items: { type: 'object' } },
					count: { type: 'number' },
					offset: { type: 'number' },
					total: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['history', 'count', 'offset', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { rid } = this.urlParams;

		const room = await LivechatRooms.findOneById(rid, { projection: { _id: 1 } });
		if (!room) {
			throw new Error('invalid-room');
		}
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();

		const history = await findLivechatTransferHistory({
			rid,
			pagination: {
				offset,
				count,
				sort,
			},
		});

		return API.v1.success(history);
	},
);

type LivechatTransferHistoryEndpoints = ExtractRoutesFromAPI<typeof livechatTransferHistoryEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatTransferHistoryEndpoints {}
}
