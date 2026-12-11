import type { IAppStorageItem } from '@rocket.chat/apps/dist/server/storage/IAppStorageItem';
import type { AppLogStorage } from '@rocket.chat/rest-typings';
import {
	ajv,
	isAppLogStoragePolicyProps,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import type { AppsRestApi } from '../rest';

const appLogStorageResponse = ajv.compile<AppLogStorage>({
	type: 'object',
	properties: {
		policy: { type: 'string', enum: ['all', 'errors', 'none'] },
		success: { type: 'boolean', enum: [true] },
	},
	required: ['policy', 'success'],
	additionalProperties: false,
});

const response = {
	200: appLogStorageResponse,
	400: validateBadRequestErrorResponse,
	401: validateUnauthorizedErrorResponse,
	403: validateForbiddenErrorResponse,
	404: validateNotFoundErrorResponse,
};

const toAppLogStorage = (storageItem: IAppStorageItem): AppLogStorage => ({
	policy: storageItem.logStoragePolicy ?? 'all',
});

export const registerAppLogStorageHandler = ({ api, _manager }: AppsRestApi) =>
	void api
		.get(
			':id/log-storage',
			{ summary: 'Get App Log Storage Policy', tags: ['Apps'], authRequired: true, permissionsRequired: ['manage-apps'], response },
			async function action() {
				const app = _manager.getOneById(this.urlParams.id);

				if (!app) {
					return api.notFound(`No App found by the id of: ${this.urlParams.id}`);
				}

				return api.success(toAppLogStorage(app.getStorageItem()));
			},
		)
		.post(
			':id/log-storage',
			{
				summary: 'Set App Log Storage Policy',
				tags: ['Apps'],
				authRequired: true,
				permissionsRequired: ['manage-apps'],
				body: isAppLogStoragePolicyProps,
				response,
			},
			async function action() {
				const app = _manager.getOneById(this.urlParams.id);

				if (!app) {
					return api.notFound(`No App found by the id of: ${this.urlParams.id}`);
				}

				await _manager.getSettingsManager().updateLogStoragePolicy(this.urlParams.id, this.bodyParams.policy);

				return api.success(toAppLogStorage(app.getStorageItem()));
			},
		);
