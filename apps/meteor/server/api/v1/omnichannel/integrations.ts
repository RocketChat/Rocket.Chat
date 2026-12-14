import type { ISetting } from '@rocket.chat/core-typings';
import {
	ajv,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { API } from '../..';
import type { ExtractRoutesFromAPI } from '../../ApiClass';
import { findIntegrationSettings } from './lib/integrations';

const livechatIntegrationsEndpoints = API.v1.get(
	'livechat/integrations.settings',
	{
		authRequired: true,
		permissionsRequired: ['view-livechat-manager'],
		response: {
			200: ajv.compile<{ settings: ISetting[] }>({
				type: 'object',
				properties: {
					settings: { type: 'array', items: { type: 'object' } },
					success: { type: 'boolean', enum: [true] },
				},
				required: ['settings', 'success'],
				additionalProperties: false,
			}),
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		return API.v1.success(await findIntegrationSettings());
	},
);

type LivechatIntegrationsEndpoints = ExtractRoutesFromAPI<typeof livechatIntegrationsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends LivechatIntegrationsEndpoints {}
}
