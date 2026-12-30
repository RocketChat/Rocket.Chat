import type { IOmnichannelSystemMessage } from '@rocket.chat/core-typings';
import { ajv, isPOSTLivechatPageVisitedParams, validateBadRequestErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../..';
import { savePageHistory } from '../../../lib/omnichannel/tracking';

API.v1.post(
	'livechat/page.visited',
	{
		summary: 'Send Visitor Navigation History',
		tags: ['Livechat Page Visited'],
		description: 'Retrieves the pages your visitor navigated on your website.',
		examples: {
			body: {
				'Example 1': {
					value: {
						token: 'iNKE8a6k6cjbqWhWd',
						rid: 'vp3D9H8ud6HYvRpvq',
						pageInfo: {
							change: 'url',
							title: '',
							location: {
								href: 'http://localhost:3000/packages/rocketchat_livechat/assets/demo.html#page-4',
							},
						},
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							page: {
								msg: '- file:///C:/Users/xyz/livechat/helloWorld.html',
								navigation: {
									page: {
										change: 'url',
										title: '',
										location: {
											href: 'file:///C:/Users/xyz/livechat/helloWorld.html',
										},
									},
									token: '38cc8c765bf77e943f6e4319c5891f6c40d8538ce83473c8987562ea1d762d04',
								},
							},
							success: true,
						},
					},
				},
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'token' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: "must have required property 'pageInfo' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		body: isPOSTLivechatPageVisitedParams,
		response: {
			200: ajv.compile<void | { page: Pick<IOmnichannelSystemMessage, 'msg' | 'navigation'> }>({
				type: 'object',
				properties: {
					page: {
						type: 'object',
						description: 'Absent when the page change is not the monitored type',
						properties: {
							msg: { type: 'string' },
							navigation: { type: 'object' },
						},
						required: ['msg', 'navigation'],
						additionalProperties: false,
					},
					success: { type: 'boolean', enum: [true] },
				},
				required: ['success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
		},
	},
	async function action() {
		const { token, rid, pageInfo } = this.bodyParams;

		const message = await savePageHistory(token, rid, pageInfo);
		if (!message) {
			return API.v1.success();
		}

		const { msg, navigation } = message as IOmnichannelSystemMessage;
		return API.v1.success({ page: { msg, navigation } });
	},
);
