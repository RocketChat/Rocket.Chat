import { XMPPServer } from '@rocket.chat/core-services';
import { ajv, validateForbiddenErrorResponse, validateUnauthorizedErrorResponse } from '@rocket.chat/rest-typings';

import type { ExtractRoutesFromAPI } from '../../../server/api/ApiClass';
import { API } from '../../../server/api/api';

type FmnProfileStatus = { on: boolean; deviations: { id: string; detail: string }[] };

const fmnProfileStatusResponseSchema = ajv.compile<FmnProfileStatus>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
		on: { type: 'boolean' },
		deviations: {
			type: 'array',
			items: {
				type: 'object',
				properties: { id: { type: 'string' }, detail: { type: 'string' } },
				required: ['id', 'detail'],
				additionalProperties: false,
			},
		},
	},
	required: ['on', 'deviations'],
	additionalProperties: false,
});

const fmnProfileEndpoints = API.v1.get(
	'xmpp/fmn-profile',
	{
		authRequired: true,
		permissionsRequired: ['view-privileged-setting'],
		license: ['federation'],
		response: {
			200: fmnProfileStatusResponseSchema,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { on, deviations } = await XMPPServer.fmnProfileStatus();
		return API.v1.success({ on, deviations: deviations.map(({ id, detail }) => ({ id, detail })) });
	},
);

export type FmnProfileEndpoints = ExtractRoutesFromAPI<typeof fmnProfileEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends FmnProfileEndpoints {}
}
