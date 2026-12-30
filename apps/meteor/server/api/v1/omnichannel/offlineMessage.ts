import { ajv, isPOSTLivechatOfflineMessageParams, validateBadRequestErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../..';
import { i18n } from '../../../lib/i18n';
import { sendOfflineMessage } from '../../../lib/omnichannel/messages';

API.v1.post(
	'livechat/offline.message',
	{
		summary: 'Send Offline Livechat Message',
		tags: ['Livechat Messages'],
		description: 'Send the offline message when no agent is available to attend the omnichannel conversation.',
		examples: {
			body: {
				'Example 1': {
					value: {
						name: 'Livechat Visitor',
						email: 'visitor@rocket.chat',
						message: 'I need help',
						department: 'Support',
						host: 'null',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							message: 'Livechat offline message sent',
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'name' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		body: isPOSTLivechatOfflineMessageParams,
		rateLimiterOptions: { numRequestsAllowed: 1, intervalTimeInMS: 5000 },
		response: {
			200: ajv.compile<{ message: string }>({
				type: 'object',
				properties: {
					message: { type: 'string' },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['message', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		const { name, email, message, department, host } = this.bodyParams;
		try {
			await sendOfflineMessage({ name, email, message, department, host });
			return API.v1.success({ message: i18n.t('Livechat_offline_message_sent') });
		} catch (e) {
			return API.v1.failure(i18n.t('Error_sending_livechat_offline_message'));
		}
	},
);
