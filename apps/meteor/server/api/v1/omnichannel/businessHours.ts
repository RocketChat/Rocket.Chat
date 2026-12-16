import type { ILivechatBusinessHour } from '@rocket.chat/core-typings';
import {
	ajv,
	isGETBusinessHourParams,
	isPOSTLivechatBusinessHoursSaveParams,
	isPOSTLivechatBusinessHoursRemoveParams,
	POSTLivechatBusinessHoursRemoveSuccessResponse,
	POSTLivechatBusinessHoursSaveSuccessResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { businessHourManager } from '../../../lib/omnichannel/business-hour';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { findLivechatBusinessHour } from './lib/businessHours';

const livechatBusinessHoursEndpoints = API.v1
	.get(
		'livechat/business-hour',
		{
			authRequired: true,
			permissionsRequired: ['view-livechat-business-hours'],
			query: isGETBusinessHourParams,
			response: {
				200: ajv.compile<{ businessHour: ILivechatBusinessHour }>({
					type: 'object',
					properties: {
						businessHour: { type: 'object', nullable: true, description: 'Null when the type is unknown or no business hour matches' },
						success: { type: 'boolean', enum: [true] },
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
		},
		async function action() {
			const { _id, type } = this.queryParams;
			const { businessHour } = await findLivechatBusinessHour(_id, type);
			return API.v1.success({
				businessHour,
			});
		},
	)
	.post(
		'livechat/business-hours.save',
		{
			response: {
				200: POSTLivechatBusinessHoursSaveSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
			authRequired: true,
			body: isPOSTLivechatBusinessHoursSaveParams,
		},
		async function action() {
			const params = this.bodyParams;

			// TODO: Remove typecasting after refactoring saveBusinessHour logic with proper type logic. See: CORE-1552
			const result = await businessHourManager.saveBusinessHour(params as unknown as ILivechatBusinessHour);

			return API.v1.success(result);
		},
	)
	.post(
		'livechat/business-hours.remove',
		{
			response: {
				200: POSTLivechatBusinessHoursRemoveSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
			authRequired: true,
			body: isPOSTLivechatBusinessHoursRemoveParams,
		},
		async function action() {
			const { _id, type } = this.bodyParams;

			await businessHourManager.removeBusinessHourByIdAndType(_id, type);

			return API.v1.success();
		},
	);

type LivechatBusinessHoursEndpoints = ExtractRoutesFromAPI<typeof livechatBusinessHoursEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatBusinessHoursEndpoints {}
}
