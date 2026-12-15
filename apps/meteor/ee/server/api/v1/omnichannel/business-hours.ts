import type { ILivechatBusinessHour } from '@rocket.chat/core-typings';
import {
	ajv,
	ajvQuery,
	paginationQueryProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import type { PaginatedRequest, PaginatedResult } from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { getPaginationItems } from '../../../../../server/api/lib/getPaginationItems';
import { findBusinessHours } from '../../../lib/omnichannel/business-hour/lib/business-hour';

const isLivechatBusinessHoursQuery = ajvQuery.compile<PaginatedRequest<{ name?: string }>>({
	type: 'object',
	properties: {
		...paginationQueryProperties,
		sort: { type: 'string', nullable: true },
		name: { type: 'string', nullable: true },
	},
	additionalProperties: false,
});

const livechatBusinessHoursEndpoints = API.v1.get(
	'livechat/business-hours',
	{
		authRequired: true,
		permissionsRequired: ['view-livechat-business-hours'],
		license: ['livechat-enterprise'],
		query: isLivechatBusinessHoursQuery,
		response: {
			200: ajv.compile<PaginatedResult<{ businessHours: ILivechatBusinessHour[] }>>({
				type: 'object',
				properties: {
					businessHours: {
						type: 'array',
						items: {
							type: 'object',
							properties: {
								_id: { type: 'string' },
								name: { type: 'string' },
								active: { type: 'boolean' },
								type: { type: 'string' },
								departments: {
									type: 'array',
									items: {
										type: 'object',
										properties: { _id: { type: 'string' }, name: { type: 'string' } },
										required: ['_id'],
										additionalProperties: false,
									},
								},
							},
							required: ['_id'],
							additionalProperties: true,
						},
					},
					count: { type: 'number' },
					offset: { type: 'number' },
					total: { type: 'number' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['businessHours', 'count', 'offset', 'total', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { offset, count } = await getPaginationItems(this.queryParams);
		const { sort } = await this.parseJsonQuery();
		const { name } = this.queryParams;

		return API.v1.success({ ...(await findBusinessHours(this.userId, { offset, count, sort }, name)) });
	},
);

type LivechatBusinessHoursEndpoints = ExtractRoutesFromAPI<typeof livechatBusinessHoursEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatBusinessHoursEndpoints {}
}
