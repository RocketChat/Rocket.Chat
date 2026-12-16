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
		summary: 'Get Livechat Integrations',
		tags: ['Livechat'],
		description: `Retrieves a list of integration settings.
Permission required: \`view-livechat-manager\`
### Changelog
| Version      | Description |
| ---------------- | ------------|
|2.2.0             | Added       |`,
		examples: {
			response: {
				200: {
					'Success Example': {
						value: {
							settings: [
								{
									_id: 'Livechat_secret_token',
									_updatedAt: '2019-10-17T13:56:07.285Z',
									autocomplete: true,
									blocked: false,
									createdAt: '2019-10-07T18:52:20.484Z',
									group: 'Livechat',
									hidden: false,
									i18nDescription: 'Livechat_secret_token_Description',
									i18nLabel: 'Secret_token',
									packageValue: '',
									secret: true,
									section: 'CRM_Integration',
									sorter: 25,
									ts: '2019-10-07T21:00:01.287Z',
									type: 'string',
									value: '',
									valueSource: 'meteorSettingsValue',
									meteorSettingsValue: '',
								},
							],
							success: true,
						},
					},
				},
			},
		},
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
