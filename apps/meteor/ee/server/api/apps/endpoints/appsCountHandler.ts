import { License } from '@rocket.chat/license';
import { ajv, validateBadRequestErrorResponse } from '@rocket.chat/rest-typings';

import { getInstallationSourceFromAppStorageItem } from '../../../../../lib/apps/getInstallationSourceFromAppStorageItem';
import { API } from '../../../../../server/api';
import type { AppsRestApi } from '../rest';

const appsCountResponse = ajv.compile<{
	totalMarketplaceEnabled: number;
	totalPrivateEnabled: number;
	maxMarketplaceApps: number;
	maxPrivateApps: number;
}>({
	type: 'object',
	properties: {
		totalMarketplaceEnabled: { type: 'integer' },
		totalPrivateEnabled: { type: 'integer' },
		maxMarketplaceApps: { type: 'integer' },
		maxPrivateApps: { type: 'integer' },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['totalMarketplaceEnabled', 'totalPrivateEnabled', 'maxMarketplaceApps', 'maxPrivateApps', 'success'],
	additionalProperties: false,
});

export const registerAppsCountHandler = ({ api, _manager }: AppsRestApi) =>
	void api.get(
		'count',
		{
			summary: 'Count Enabled Apps',
			tags: ['Apps'],
			authRequired: false,
			response: {
				200: appsCountResponse,
				400: validateBadRequestErrorResponse,
			},
		},
		async function action() {
			const apps = await _manager.get({ enabled: true });
			const { maxMarketplaceApps, maxPrivateApps } = License.getAppsConfig();

			return API.v1.success({
				totalMarketplaceEnabled: apps.filter((app) => getInstallationSourceFromAppStorageItem(app.getStorageItem()) === 'marketplace')
					.length,
				totalPrivateEnabled: apps.filter((app) => getInstallationSourceFromAppStorageItem(app.getStorageItem()) === 'private').length,
				maxMarketplaceApps,
				maxPrivateApps,
			});
		},
	);
