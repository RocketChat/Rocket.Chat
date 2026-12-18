import {
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
	validateSuccessResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../../../../../server/api';
import type { ExtractRoutesFromAPI } from '../../../../../server/api/ApiClass';
import { setSLAToInquiry } from './lib/inquiries';

const isLivechatInquirySetSLABody = ajv.compile<{ roomId: string; sla: string }>({
	type: 'object',
	properties: {
		roomId: { type: 'string', minLength: 1 },
		sla: { type: 'string', minLength: 1 },
	},
	required: ['roomId', 'sla'],
	additionalProperties: false,
});

const livechatInquiriesEndpoints = API.v1.put(
	'livechat/inquiry.setSLA',
	{
		summary: 'Set SLA Policy to Inquiry',
		tags: ['Omnichannel Inquiries'],
		description: `<div style="text-align: center; margin: 1rem 0 1rem 0;"><img src="https://raw.githubusercontent.com/RocketChat/Rocket.Chat-Open-API/main/images/Enterprise%20tag.svg" alt="Enterprise" style="display: block; margin: auto;"></div>

Set <a href="https://docs.rocket.chat/docs/sla-policies" target="_blank">SLA policy</a> to an inquiry. You can only set the policy for an inquiry that has not been taken by an agent.

At least one of the following permissions is required:
* \`view-l-room\`
* \`manage-livechat-sla\`

### Changelog
| Version | Description  |
| ------- |--------------|
| 5.0.0  | Added         |`,
		examples: {
			body: {
				'Example 1': {
					value: {
						roomId: 'ZDYMFPpvnXgptmzMs',
						sla: '6417f67528384134ed600dc6',
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "The 'roomId' param is required",
						},
					},
					'Example 2': {
						value: {
							success: false,
							error: 'error-invalid-inquiry',
						},
					},
				},
			},
		},
		authRequired: true,
		permissionsRequired: {
			PUT: { permissions: ['view-l-room', 'manage-livechat-sla'], operation: 'hasAny' },
		},
		license: ['livechat-enterprise'],
		body: isLivechatInquirySetSLABody,
		response: {
			200: validateSuccessResponse,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { roomId, sla } = this.bodyParams;
		await setSLAToInquiry({
			userId: this.userId,
			roomId,
			sla,
		});
		return API.v1.success();
	},
);

type LivechatInquiriesEndpoints = ExtractRoutesFromAPI<typeof livechatInquiriesEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatInquiriesEndpoints {}
}
