import {
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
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
		authRequired: true,
		permissionsRequired: {
			PUT: { permissions: ['view-l-room', 'manage-livechat-sla'], operation: 'hasAny' },
		},
		license: ['livechat-enterprise'],
		body: isLivechatInquirySetSLABody,
		response: {
			200: ajv.compile<void>({
				type: 'object',
				properties: { success: { type: 'boolean', enum: [true] } },
				required: ['success'],
				additionalProperties: false,
			}),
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
