import { isClientSafeError } from '@rocket.chat/core-services';
import type { ICustomSound } from '@rocket.chat/core-typings';
import { CustomSounds } from '@rocket.chat/models';
import type { PaginatedResult } from '@rocket.chat/rest-typings';
import {
	ajv,
	isCustomSoundsCreateProps,
	isCustomSoundsDeleteProps,
	isCustomSoundsGetOneProps,
	isCustomSoundsListProps,
	isCustomSoundsUpdateProps,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateNotFoundErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';

import { MAX_CUSTOM_SOUND_SIZE_BYTES, CUSTOM_SOUND_ALLOWED_MIME_TYPES } from '../../../lib/constants';
import { getExtension, getMimeTypeFromFileName } from '../../../lib/mimeTypes';
import { SystemLogger } from '../../lib/logger/system';
import { deleteCustomSound } from '../../lib/media/custom-sounds/lib/deleteCustomSound';
import { insertOrUpdateSound } from '../../lib/media/custom-sounds/lib/insertOrUpdateSound';
import { uploadCustomSound } from '../../lib/media/custom-sounds/lib/uploadCustomSound';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { getPaginationItems } from '../lib/getPaginationItems';
import { getUploadFormData } from '../lib/getUploadFormData';

const createCustomSoundsResponse = ajv.compile<{ sound: Pick<ICustomSound, '_id'>; success: boolean }>({
	additionalProperties: false,
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			description: 'Indicates if the request was successful.',
		},
		sound: {
			type: 'object',
			properties: {
				_id: {
					type: 'string',
					description: 'The ID of the sound.',
				},
			},
			required: ['_id'],
		},
	},
	required: ['success', 'sound'],
});

const updateCustomSoundsResponse = ajv.compile<{ success: boolean }>({
	additionalProperties: false,
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			description: 'Indicates if the request was successful.',
		},
	},
	required: ['success'],
});

const deleteCustomSoundsResponse = ajv.compile<void>({
	additionalProperties: false,
	type: 'object',
	properties: {
		success: {
			type: 'boolean',
			description: 'Indicates if the request was successful.',
		},
	},
	required: ['success'],
});

const customSoundsEndpoints = API.v1
	.get(
		'custom-sounds.list',
		{
			summary: 'List Custom Sounds',
			tags: ['Custom Sounds'],
			description: `List all custom sounds. 

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Removed the \`query\` parameter.       |
| 2.4.0            | Added       |
| 2.4.0            | Added \`name\` query parameter for filtering.      |`,
			examples: {
				query: {
					offset: 50,
					count: 50,
					name: 'drill',
				},
				response: {
					200: {
						Success: {
							value: {
								sounds: [
									{
										_id: '65462caea2f73c7460e18f83',
										name: 'doremi',
										extension: 'mp3',
										_updatedAt: '2023-11-04T11:36:14.171Z',
									},
								],
								count: 1,
								offset: 0,
								total: 1,
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				name: 'Filter list by the name of the custom sound.',
				sort: `Sort the results in ascending (\`1\`) or descending (\`-1\`) order. The options are:
 * \`name\`: Sort the results by name. For example, \`sort={"name": 1}\` (default) or \`sort={"name": -1}\`.
 * \`_id\`: Sort by ID. For example, \`sort={"_id": 1}\` or \`sort={"_id": -1}\`.`,
			},
			response: {
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				200: ajv.compile<
					PaginatedResult<{
						sounds: ICustomSound[];
					}>
				>({
					additionalProperties: false,
					type: 'object',
					properties: {
						...paginatedResponseProperties,
						success: {
							type: 'boolean',
							description: 'Indicates if the request was successful.',
						},
						sounds: {
							type: 'array',
							items: {
								$ref: '#/components/schemas/ICustomSound',
							},
						},
					},
					required: ['count', 'offset', 'total', 'sounds', 'success'],
				}),
			},
			query: isCustomSoundsListProps,
			authRequired: true,
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();

			const { name } = this.queryParams;

			const filter = {
				...(name ? { name: { $regex: escapeRegExp(name), $options: 'i' } } : {}),
			};

			const { cursor, totalCount } = CustomSounds.findPaginated(filter, {
				sort: sort || { name: 1 },
				skip: offset,
				limit: count,
			});
			const [sounds, total] = await Promise.all([cursor.toArray(), totalCount]);

			return API.v1.success({
				sounds,
				count: sounds.length,
				offset,
				total,
			});
		},
	)
	.get(
		'custom-sounds.getOne',
		{
			summary: 'Get Custom Sound',
			tags: ['Custom Sounds'],
			description: `- Returns one custom sound record for the workspace. You must pass the sound’s \`_id\` as a query parameter.

- Authentication is required. The response includes the sound’s metadata (\`name\`, \`extension\`, \`_updatedAt\`), not the binary file.

### Changelog

| Version | Description |
| ------- | ----------- |
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
| 8.3.0   | Added       |`,
			examples: {
				query: {
					_id: '65462caea2f73c7460e18f83',
				},
				response: {
					200: {
						'Request succeeded; returns the sound metadata.': {
							value: {
								success: true,
								sound: {
									_id: '65462caea2f73c7460e18f83',
									name: 'doremi',
									extension: 'mp3',
									_updatedAt: '2023-11-04T11:36:14.171Z',
								},
							},
						},
					},
					400: {
						'Invalid or missing _id': {
							value: {
								success: false,
								error: '[The required "_id" query param is missing.]',
								errorType: 'The required "_id" query param is missing.',
							},
						},
					},
					401: {
						'Unauthorized login attempt': {
							value: {
								success: false,
								error: 'You must be logged in to do this.',
							},
						},
					},
					403: {
						'No permission': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
					404: {
						'Sound not found': {
							value: {
								success: false,
								error: 'Custom Sound not found.',
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_id: 'ID of the custom sound',
			},
			response: {
				200: ajv.compile<{ sound: ICustomSound; success: boolean }>({
					additionalProperties: false,
					type: 'object',
					properties: {
						sound: {
							$ref: '#/components/schemas/ICustomSound',
						},
						success: {
							type: 'boolean',
							description: 'Indicates if the request was successful.',
						},
					},
					required: ['sound', 'success'],
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
			},
			query: isCustomSoundsGetOneProps,
			authRequired: true,
		},
		async function action() {
			const { _id } = this.queryParams;

			const sound = await CustomSounds.findOneById(_id);

			if (!sound) {
				return API.v1.notFound('Custom Sound not found.');
			}

			return API.v1.success({ sound });
		},
	)
	.post(
		'custom-sounds.create',
		{
			summary: 'Create Custom Sound',
			tags: ['Custom Sounds'],
			description: `Upload a new custom sound to the workspace.

- The request must be sent as \`multipart/form-data\` and contain the audio file in the \`sound\` field and the display name in the \`name\` field.

- The file size must not exceed \`5 MB\` (5242880 bytes), and the file MIME type must be one of \`audio/mpeg\`, \`audio/mp3\`, \`audio/wav\`, or \`audio/x-wav\`.

This endpoint replaces the DDP methods \`insertOrUpdateSound\` and \`uploadCustomSound\`, which were removed in 9.0.0.

Permission required: \`manage-sounds\`

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
| 8.5.0   | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							name: 'doremi',
						},
					},
				},
				response: {
					200: {
						'Success Example': {
							value: {
								sound: {
									_id: '65462caea2f73c7460e18f83',
								},
								success: true,
							},
						},
					},
					400: {
						'MIME type not allowed': {
							value: {
								success: false,
								error: 'MIME type not allowed',
							},
						},
						'File too large': {
							value: {
								success: false,
								error: '[error-file-too-large]',
							},
						},
						'Name already in use': {
							value: {
								success: false,
								error: 'The custom sound name is already in use [Custom_Sound_Error_Name_Already_In_Use]',
							},
						},
						'Invalid name': {
							value: {
								success: false,
								error: '<script> is not a valid name',
							},
						},
						'Missing required field': {
							value: {
								success: false,
								error: "must have required property 'name' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			response: {
				200: createCustomSoundsResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			bodyContentType: 'multipart/form-data',
			bodySchema: {
				type: 'object',
				properties: { sound: { type: 'string', contentMediaType: 'application/octet-stream' }, name: { type: 'string' } },
				required: ['sound', 'name'],
			},
			authRequired: true,
			permissionsRequired: ['manage-sounds'],
		},
		async function action() {
			const { fields, fileBuffer, filename } = await getUploadFormData(
				{
					request: this.request,
				},
				{
					field: 'sound',
					sizeLimit: MAX_CUSTOM_SOUND_SIZE_BYTES,
					validate: isCustomSoundsCreateProps,
				},
			);

			const computedMimeType = getMimeTypeFromFileName(filename);
			if (!CUSTOM_SOUND_ALLOWED_MIME_TYPES.includes(computedMimeType)) {
				return API.v1.failure('MIME type not allowed');
			}

			// We extract its extension from the name or use getExtension() as fallback.
			const soundExtension =
				(filename.includes('.') ? filename.split('.').pop()?.toLowerCase() : undefined) || getExtension(computedMimeType);

			try {
				const _id = await insertOrUpdateSound({
					name: fields.name,
					extension: soundExtension,
				});
				await uploadCustomSound(fileBuffer, computedMimeType, { _id, name: fields.name, extension: soundExtension });
				return API.v1.success({ sound: { _id } });
			} catch (error) {
				SystemLogger.error({ error });
				return API.v1.failure(error instanceof Error ? error.message : 'Unknown error');
			}
		},
	)
	.post(
		'custom-sounds.update',
		{
			summary: 'Update Custom Sound',
			tags: ['Custom Sounds'],
			description: `Update an existing custom sound.

- The request must be sent as \`multipart/form-data\`. The \`_id\` and \`name\` fields are required; the \`sound\` file field is optional and only required when replacing the audio file.

- When a new file is provided, the file size must not exceed \`5 MB\` (5242880 bytes), and the file MIME type must be one of \`audio/mpeg\`, \`audio/mp3\`, \`audio/wav\`, or \`audio/x-wav\`.

This endpoint replaces the DDP methods \`insertOrUpdateSound\` and \`uploadCustomSound\`, which were removed in 9.0.0.

Permission required: \`manage-sounds\`

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
| 8.5.0   | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							_id: '65462caea2f73c7460e18f83',
							name: 'doremi-v2',
						},
					},
				},
				response: {
					400: {
						'Sound not found': {
							value: {
								success: false,
								error: 'Custom Sound not found.',
							},
						},
						'MIME type not allowed': {
							value: {
								success: false,
								error: 'MIME type not allowed',
							},
						},
						'File too large': {
							value: {
								success: false,
								error: '[error-file-too-large]',
							},
						},
						'Name already in use': {
							value: {
								success: false,
								error: 'The custom sound name is already in use [Custom_Sound_Error_Name_Already_In_Use]',
							},
						},
						'Invalid name': {
							value: {
								success: false,
								error: '<script> is not a valid name',
							},
						},
						'Missing required field': {
							value: {
								success: false,
								error: "must have required property '_id' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			response: {
				200: updateCustomSoundsResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
			},
			bodyContentType: 'multipart/form-data',
			bodySchema: {
				type: 'object',
				properties: {
					sound: { type: 'string', contentMediaType: 'application/octet-stream' },
					_id: { type: 'string' },
					name: { type: 'string' },
				},
				required: ['_id', 'name'],
			},
			authRequired: true,
			permissionsRequired: ['manage-sounds'],
		},
		async function action() {
			const { fields, fileBuffer, filename } = await getUploadFormData(
				{
					request: this.request,
				},
				{
					field: 'sound',
					fileOptional: true,
					sizeLimit: MAX_CUSTOM_SOUND_SIZE_BYTES,
					validate: isCustomSoundsUpdateProps,
				},
			);

			let computedMimeType = '';
			if (fileBuffer) {
				computedMimeType = getMimeTypeFromFileName(filename);
				if (!CUSTOM_SOUND_ALLOWED_MIME_TYPES.includes(computedMimeType)) {
					return API.v1.failure('MIME type not allowed');
				}
			}

			const soundToUpdate = await CustomSounds.findOneById<Pick<ICustomSound, '_id' | 'name' | 'extension'>>(fields._id, {
				projection: { _id: 1, name: 1, extension: 1 },
			});
			if (!soundToUpdate) {
				return API.v1.failure('Custom Sound not found.');
			}

			// If new file, we'll extract its extension or use getExtension() as fallback. If there's no new file, we will keep the current extension.
			const nextExtension = fileBuffer
				? (filename.includes('.') ? filename.split('.').pop()?.toLowerCase() : undefined) || getExtension(computedMimeType)
				: soundToUpdate.extension;

			try {
				await insertOrUpdateSound({
					_id: fields._id,
					name: fields.name,
					extension: nextExtension,
					previousName: soundToUpdate.name,
					previousExtension: soundToUpdate.extension,
				});
				if (fileBuffer) {
					await uploadCustomSound(fileBuffer, computedMimeType, {
						_id: fields._id,
						name: fields.name,
						previousExtension: soundToUpdate.extension,
						extension: nextExtension,
					});
				}
				return API.v1.success({});
			} catch (error) {
				SystemLogger.error({ error });
				return API.v1.failure(error instanceof Error ? error.message : 'Unknown error');
			}
		},
	)
	.post(
		'custom-sounds.delete',
		{
			summary: 'Delete Custom Sound',
			tags: ['Custom Sounds'],
			description: `Delete a custom sound from the workspace by its \`_id\`. This also removes the associated audio file from storage. This endpoint replaces the DDP method \`deleteCustomSound\`, which was removed in 9.0.0.

Permission required: \`manage-sounds\`

### Changelog
| Version | Description |
| ------- | ----------- |
|9.0.0   | The \`403\` response returns \`errorType: error-forbidden\`.       |
| 8.6.0   | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							_id: '65462caea2f73c7460e18f83',
						},
					},
				},
				response: {
					400: {
						'Invalid sound': {
							value: {
								success: false,
								error: 'Custom_Sound_Error_Invalid_Sound',
							},
						},
						'Missing required field': {
							value: {
								success: false,
								error: "must have required property '_id' [error-invalid-params]",
								errorType: 'error-invalid-params',
							},
						},
					},
					403: {
						'Permission Error': {
							value: {
								success: false,
								error: 'User does not have the permissions required for this action',
								errorType: 'error-forbidden',
							},
						},
					},
				},
			},
			response: {
				200: deleteCustomSoundsResponse,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
				403: validateForbiddenErrorResponse,
				404: validateNotFoundErrorResponse,
				500: validateInternalErrorResponse,
			},
			authRequired: true,
			body: isCustomSoundsDeleteProps,
			permissionsRequired: ['manage-sounds'],
		},
		async function action() {
			const { _id } = this.bodyParams;

			try {
				await deleteCustomSound(_id);

				return API.v1.success();
			} catch (error: unknown) {
				this.logger.error({ error });

				if (isClientSafeError(error) && error.error === 'Custom_Sound_Error_Invalid_Sound') {
					return API.v1.failure(error.error);
				}

				return API.v1.internalError();
			}
		},
	);

export type CustomSoundEndpoints = ExtractRoutesFromAPI<typeof customSoundsEndpoints>;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends CustomSoundEndpoints {}
}
