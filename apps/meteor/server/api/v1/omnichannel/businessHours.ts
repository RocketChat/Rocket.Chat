import type { ILivechatBusinessHour } from '@rocket.chat/core-typings';
import {
	ajv,
	isGETBusinessHourParams,
	isPOSTLivechatBusinessHoursSaveParams,
	isPOSTLivechatBusinessHoursRemoveParams,
	isPOSTLivechatBusinessHoursStatusParams,
	POSTLivechatBusinessHoursRemoveSuccessResponse,
	POSTLivechatBusinessHoursSaveSuccessResponse,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateSuccessResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import { businessHourManager } from '../../../lib/omnichannel/business-hour';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { findLivechatBusinessHour, setLivechatBusinessHoursEnabled } from './lib/businessHours';

const livechatBusinessHoursEndpoints = API.v1
	.get(
		'livechat/business-hour',
		{
			summary: 'Get Default Business Hour',
			tags: ['Omnichannel Business Hours'],
			description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Fetches the default business hours of a workspace.
Permission required: \`view-livechat-business-hours\``,
			examples: {
				response: {
					200: {
						'Example 1': {
							value: {
								businessHour: {
									_id: '62f14dd55026d9aac120c653',
									name: '',
									active: true,
									type: 'default',
									ts: '2022-08-08T17:54:29.441Z',
									workHours: [
										{
											day: 'Monday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Monday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Monday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Monday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Monday',
													time: '20:00',
												},
											},
											code: 1,
											open: true,
										},
										{
											day: 'Tuesday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Tuesday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Tuesday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Tuesday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Tuesday',
													time: '20:00',
												},
											},
											code: 2,
											open: true,
										},
										{
											day: 'Wednesday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Wednesday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Wednesday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Wednesday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Wednesday',
													time: '20:00',
												},
											},
											code: 3,
											open: true,
										},
										{
											day: 'Thursday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Thursday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Thursday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Thursday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Thursday',
													time: '20:00',
												},
											},
											code: 4,
											open: true,
										},
										{
											day: 'Friday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Friday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Friday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Friday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Friday',
													time: '20:00',
												},
											},
											code: 5,
											open: true,
										},
										{
											day: 'Saturday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Saturday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Saturday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Saturday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Saturday',
													time: '20:00',
												},
											},
											code: 6,
											open: false,
										},
										{
											day: 'Sunday',
											start: {
												time: '08:00',
												utc: {
													dayOfWeek: 'Sunday',
													time: '08:00',
												},
												cron: {
													dayOfWeek: 'Sunday',
													time: '08:00',
												},
											},
											finish: {
												time: '20:00',
												utc: {
													dayOfWeek: 'Sunday',
													time: '20:00',
												},
												cron: {
													dayOfWeek: 'Sunday',
													time: '20:00',
												},
											},
											code: 7,
											open: false,
										},
									],
									timezone: {
										name: 'Africa/Abidjan',
										utc: '0',
									},
									_updatedAt: '2023-01-02T18:30:31.632Z',
								},
								success: true,
							},
						},
					},
				},
			},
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
			summary: 'Create a Business Hour',
			tags: ['Omnichannel Business Hours'],
			description: 'Use this endpoint to create a new Omnichannel business hour.',
			examples: {
				body: {
					'Example 1': {
						value: {
							name: 'api-BH',
							timezoneName: 'Asia/Bangkok',
							daysOpen: ['Monday', 'Wednesday'],
							departmentsToApplyBusinessHour: 'TEST-DEPT',
							active: true,
							type: 'custom',
							workHours: [
								{
									day: 'Monday',
									start: '08:00:00',
									finish: '16:00:00',
									open: true,
								},
								{
									day: 'Wednesday',
									start: '08:00:00',
									finish: '16:00:00',
									open: true,
								},
							],
							_id: '6953b3bc6ff48667974be88e',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								errorType: 'error-invalid-params',
								error: "must have required property 'name'",
							},
						},
					},
				},
			},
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
			summary: 'Remove Business Hour',
			tags: ['Omnichannel Business Hours'],
			description: 'Remove an Omnichannel business hour.',
			examples: {
				body: {
					'Example 1': {
						value: {
							_id: '6953aca46ff48667974be88c',
							type: 'custom',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								errorType: 'error-invalid-params',
								error: "must have required property '_id'",
							},
						},
					},
				},
			},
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
	)
	.post(
		'livechat/business-hours.status',
		{
			summary: 'Enable or Disable Business Hours',
			tags: ['Omnichannel Business Hours'],
			description: `Enables or disables Omnichannel business hours for the workspace.
Permission required: \`edit-privileged-setting\` or \`manage-livechat-managers\``,
			examples: {
				body: {
					Enable: {
						value: {
							enabled: true,
						},
					},
				},
				response: {
					400: {
						'Invalid Parameter': {
							value: {
								success: false,
								errorType: 'error-invalid-params',
								error: "must have required property 'enabled'",
							},
						},
					},
				},
			},
			response: {
				200: validateSuccessResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			authRequired: true,
			twoFactorRequired: true,
			twoFactorOptions: { disableRememberMe: true },
			permissionsRequired: {
				POST: {
					permissions: ['edit-privileged-setting', 'manage-livechat-managers'],
					operation: 'hasAny',
				},
			},
			body: isPOSTLivechatBusinessHoursStatusParams,
		},
		async function action() {
			const { enabled } = this.bodyParams;

			const status = await setLivechatBusinessHoursEnabled(enabled, {
				_id: this.userId,
				username: this.user.username,
				ip: this.requestIp as string,
				useragent: this.request.headers.get('user-agent') || '',
			});

			if (status === 'not-found') {
				return API.v1.failure('Setting not found', 'error-invalid-setting');
			}
			if (status === 'blocked') {
				return API.v1.failure('Setting is blocked', 'error-setting-blocked');
			}

			return API.v1.success();
		},
	);

type LivechatBusinessHoursEndpoints = ExtractRoutesFromAPI<typeof livechatBusinessHoursEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatBusinessHoursEndpoints {}
}
