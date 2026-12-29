import { Settings } from '@rocket.chat/models';
import {
	ajv,
	isAssetsUnsetAssetProps,
	validateUnauthorizedErrorResponse,
	validateForbiddenErrorResponse,
	validateBadRequestErrorResponse,
} from '@rocket.chat/rest-typings';

import { RocketChatAssets, refreshClients } from '../../lib/media/assets';
import { notifyOnSettingChangedById } from '../../lib/notifyListener';
import { settings } from '../../settings';
import { updateAuditedByUser } from '../../settings/lib/auditedSettingUpdates';
import { API } from '../api';
import { getUploadFormData } from '../lib/getUploadFormData';

const successResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: { success: { type: 'boolean', enum: [true] } },
	required: ['success'],
	additionalProperties: false,
});

API.v1.post(
	'assets.setAsset',
	{
		summary: 'Set Asset',
		tags: ['Assets'],
		description: `Upload an <a href="https://docs.rocket.chat/docs/assets" target="_blank"> asset</a> by name. Permissions required: \`manage-assets\`. Make sure that the workspace's <a href='https://docs.rocket.chat/docs/file-upload' target='_blank'>file upload settings</a> are configured as required. The allowed file size and type depend on the file upload settings.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|0.69.0           | Added       |`,
		examples: {
			response: {
				400: {
					'No asset name': {
						value: {
							success: false,
							error: 'Invalid asset',
						},
					},
					'Example 1': {
						value: {
							success: false,
							error: '[No file uploaded]',
							errorType: 'No file uploaded',
						},
					},
				},
			},
		},
		bodyContentType: 'multipart/form-data',
		bodySchema: {
			type: 'object',
			properties: {
				asset: { type: 'string', contentMediaType: 'application/octet-stream' },
				assetName: { type: 'string' },
				refreshAllClients: { type: 'boolean' },
			},
			required: ['asset'],
		},
		authRequired: true,
		permissionsRequired: ['manage-assets'],
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const asset = await getUploadFormData(
			{
				request: this.request,
			},
			{ field: 'asset', sizeLimit: settings.get('FileUpload_MaxFileSize') },
		);

		const { fileBuffer, fields, filename, mimetype } = asset;

		const { refreshAllClients, assetName: customName } = fields;

		const assetName = customName || filename;
		const assetsKeys = Object.keys(RocketChatAssets.assets);

		const isValidAsset = assetsKeys.includes(assetName);
		if (!isValidAsset) {
			throw new Error('Invalid asset');
		}

		const { key, value } = await RocketChatAssets.setAssetWithBuffer(fileBuffer, mimetype, assetName);

		const { modifiedCount } = await updateAuditedByUser({
			_id: this.userId,
			username: this.user.username ?? '',
			ip: this.requestIp ?? '',
			useragent: this.request.headers.get('user-agent') ?? '',
		})(Settings.updateValueNotBlockedById, key, value);

		if (modifiedCount) {
			void notifyOnSettingChangedById(key);
		}

		if (refreshAllClients) {
			await refreshClients(this.userId);
		}

		return API.v1.success();
	},
);

API.v1.post(
	'assets.unsetAsset',
	{
		summary: 'Unset Asset',
		tags: ['Assets'],
		description: `Remove an asset by name. Permissions required: \`manage-assets\` .

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|0.69.0           | Added       |`,
		examples: {
			body: {
				Example: {
					value: {
						assetName: 'logo',
						refreshAllClients: true,
					},
				},
			},
			response: {
				400: {
					'Example 1': {
						value: {
							success: false,
							error: "must have required property 'assetName' [error-invalid-params]",
							errorType: 'error-invalid-params',
						},
					},
				},
			},
		},
		authRequired: true,
		body: isAssetsUnsetAssetProps,
		permissionsRequired: ['manage-assets'],
		response: {
			200: successResponseSchema,
			400: validateBadRequestErrorResponse,
			401: validateUnauthorizedErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const { assetName, refreshAllClients } = this.bodyParams;
		const isValidAsset = Object.keys(RocketChatAssets.assets).includes(assetName);
		if (!isValidAsset) {
			throw Error('Invalid asset');
		}

		const { key, value } = await RocketChatAssets.unsetAsset(assetName);

		const { modifiedCount } = await updateAuditedByUser({
			_id: this.userId,
			username: this.user.username ?? '',
			ip: this.requestIp ?? '',
			useragent: this.request.headers.get('user-agent') ?? '',
		})(Settings.updateValueNotBlockedById, key, value);

		if (modifiedCount) {
			void notifyOnSettingChangedById(key);
		}

		if (refreshAllClients) {
			await refreshClients(this.userId);
		}
		return API.v1.success();
	},
);
