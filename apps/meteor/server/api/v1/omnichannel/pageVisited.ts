import type { IOmnichannelSystemMessage } from '@rocket.chat/core-typings';
import { ajv, isPOSTLivechatPageVisitedParams, validateBadRequestErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../..';
import { savePageHistory } from '../../../lib/omnichannel/tracking';

API.v1.post(
	'livechat/page.visited',
	{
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
