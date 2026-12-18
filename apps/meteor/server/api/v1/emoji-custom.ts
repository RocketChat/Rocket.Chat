import { Media, ClientSafeError } from '@rocket.chat/core-services';
import type { IEmojiCustom, RocketChatRecordDeleted } from '@rocket.chat/core-typings';
import { EmojiCustom } from '@rocket.chat/models';
import type { PaginatedRequest } from '@rocket.chat/rest-typings';
import {
	ajv,
	ajvQuery,
	isEmojiCustomList,
	paginatedResponseProperties,
	validateBadRequestErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';
import { escapeRegExp } from '@rocket.chat/tools';
import type { WithId } from 'mongodb';

import type { EmojiData } from '../../lib/media/emoji-custom/lib/insertOrUpdateEmoji';
import { insertOrUpdateEmoji } from '../../lib/media/emoji-custom/lib/insertOrUpdateEmoji';
import { uploadEmojiCustomWithBuffer } from '../../lib/media/emoji-custom/lib/uploadEmojiCustom';
import { deleteEmojiCustom } from '../../meteor-methods/media/deleteEmojiCustom';
import { settings } from '../../settings';
import { API } from '../api';
import type { ExtractRoutesFromAPI } from '../ApiClass';
import { findEmojisCustom } from '../lib/emoji-custom';
import { getPaginationItems } from '../lib/getPaginationItems';
import { getUploadFormData } from '../lib/getUploadFormData';

const emojiDeleteBodySchema = ajv.compile<{ emojiId: string }>({
	type: 'object',
	properties: { emojiId: { type: 'string', minLength: 1 } },
	required: ['emojiId'],
	additionalProperties: false,
});

const emojiCustomAllResponseSchema = ajv.compile<{ emojis: IEmojiCustom[]; count: number; offset: number; total: number }>({
	type: 'object',
	properties: {
		emojis: {
			type: 'array',
			items: { $ref: '#/components/schemas/IEmojiCustom' },
		},
		...paginatedResponseProperties,
		success: { type: 'boolean', enum: [true] },
	},
	required: ['emojis', 'count', 'offset', 'total', 'success'],
	additionalProperties: false,
});

const emojiCustomDeleteResponseSchema = ajv.compile<void>({
	type: 'object',
	properties: {
		success: { type: 'boolean', enum: [true] },
	},
	required: ['success'],
	additionalProperties: false,
});

function validateDateParam(paramName: string, paramValue: string | undefined): Date | undefined {
	if (!paramValue) {
		return undefined;
	}

	const date = new Date(paramValue);
	if (isNaN(date.getTime())) {
		throw new ClientSafeError('error-roomId-param-invalid', `The "${paramName}" query parameter must be a valid date.`);
	}

	return date;
}

const emojiCustomListResponseSchema = ajv.compile<{
	emojis: { update: IEmojiCustom[]; remove: WithId<RocketChatRecordDeleted<IEmojiCustom>>[] };
}>({
	type: 'object',
	properties: {
		emojis: {
			type: 'object',
			properties: {
				update: { type: 'array', items: { type: 'object' } },
				remove: { type: 'array', items: { type: 'object' } },
			},
			required: ['update', 'remove'],
		},
		success: { type: 'boolean', enum: [true] },
	},
	required: ['emojis', 'success'],
	additionalProperties: false,
});

const emojiCustomCreateEndpoints = API.v1
	.get(
		'emoji-custom.list',
		{
			summary: 'Get Updated List of Custom Emojis',
			tags: ['Custom Emoji'],
			description: `Get a list of updated and removed emojis.

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|9.0.0   | Removed the \`query\` parameter.       |
|7.0.0            | Added  \`_id\` and  \`_updatedAt\` query parameter     |
|0.75.0            | Added       |`,
			examples: {
				query: {
					updatedSince: '2017-11-25T15:08:17.248Z',
					_updatedAt: '2024-11-02T06:40:43.751Z',
					_id: '6725ca0a101755229a8cb3bf',
				},
				response: {
					200: {
						'Success Example': {
							value: {
								emojis: {
									update: [
										{
											_id: 'S5XvYppoLrLd9JvQm',
											name: 'teste',
											aliases: [],
											extension: 'jpg',
											_updatedAt: '2019-02-18T16:48:35.119Z',
										},
									],
									remove: [
										{
											_id: '2dbVBG434dnsdh23',
											name: 'teste3',
											aliases: [],
											extension: 'jpg',
											_updatedAt: '2019-02-18T16:48:35.119Z',
										},
									],
								},
								success: true,
							},
						},
					},
				},
			},
			parameterDescriptions: {
				_updatedAt: 'Only returns emojis updated after this ISO 8601 date and time.',
				updatedSince:
					'Date since the emojis were updated. Format: ISO string. When you provide the `updatedSince` query parameter in the URL then the `update` and `remove` in the response will contain only those updated and removed since this date and time.',
				_id: 'Filter list by custom emoji id.',
			},
			authRequired: true,
			query: isEmojiCustomList,
			response: {
				200: emojiCustomListResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { updatedSince, _updatedAt, _id } = this.queryParams;

			const updatedSinceDate = validateDateParam('updatedSince', updatedSince);
			const _updatedAtDate = validateDateParam('_updatedAt', _updatedAt);

			if (updatedSinceDate) {
				const [update, remove] = await Promise.all([
					EmojiCustom.find({
						...(_id ? { _id } : {}),
						...(_updatedAtDate ? { _updatedAt: { $gt: _updatedAtDate } } : {}),
						_updatedAt: { $gt: updatedSinceDate },
					}).toArray(),
					EmojiCustom.trashFindDeletedAfter(updatedSinceDate).toArray(),
				]);

				return API.v1.success({
					emojis: {
						update,
						remove,
					},
				});
			}

			return API.v1.success({
				emojis: {
					update: await EmojiCustom.find({
						...(_id ? { _id } : {}),
						...(_updatedAtDate ? { _updatedAt: { $gt: _updatedAtDate } } : {}),
					}).toArray(),
					remove: [],
				},
			});
		},
	)
	.get(
		'emoji-custom.all',
		{
			summary: 'List All Custom Emojis',
			tags: ['Custom Emoji'],
			description: `List all custom emojis.


### Changelog
| Version      | Description | 
| ---------------- | ------------|
|7.11.0            | Added the \`name\` query parameter       |
|0.63.0            | Added       |`,
			examples: {
				query: {
					name: 'emoji-one',
					offset: 50,
					count: 50,
				},
				response: {
					200: {
						Example: {
							value: {
								emojis: [
									{
										_id: '6542e83aa2f73c7460e18efb',
										name: 'happy',
										aliases: ['happy-gang'],
										extension: 'png',
										_updatedAt: '2023-11-02T00:07:22.433Z',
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
				sort: 'JSON object of fields to order by, with 1 for ascending and -1 for descending, for example `{"name": 1}`.',
				name: 'Enter the emoji name you want to find. This parameter is optional.',
				offset:
					'Number of items to "skip" in the query, i.e. requests return count items, skipping the first offset items.  Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
				count:
					'The number of items to return. Refer to the [official documentation](https://docs.rocket.chat/apidocs/query-parameters#pagination) to learn more.',
			},
			authRequired: true,
			// open schema (no additionalProperties: false): pagination/query helpers travel alongside `name`
			query: ajvQuery.compile<PaginatedRequest<{ name?: string }, 'name'>>({
				type: 'object',
				properties: {
					name: { type: 'string' },
					count: { type: 'number' },
					offset: { type: 'number' },
					sort: { type: 'string' },
				},
			}),
			response: {
				200: emojiCustomAllResponseSchema,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { offset, count } = await getPaginationItems(this.queryParams);
			const { sort } = await this.parseJsonQuery();
			const { name } = this.queryParams;

			return API.v1.success(
				await findEmojisCustom({
					query: name
						? {
								name: {
									$regex: escapeRegExp(name),
									$options: 'i',
								},
							}
						: {},
					pagination: {
						offset,
						count,
						sort,
					},
				}),
			);
		},
	)
	.post(
		'emoji-custom.create',
		{
			summary: 'Create an Emoji',
			tags: ['Custom Emoji'],
			description: `Upload a custom emoji to the workspace. Make sure that you have configured the storage system. For details, refer to the [Manage Custom Sounds and Emojis](https://docs.rocket.chat/docs/manage-custom-sounds-and-emojis) document.

Permission required: \`manage-emoji\`

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|0.74.0            | Added       |`,
			examples: {
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'Missing Content-Type',
							},
						},
						'Example 2': {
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
					emoji: { type: 'string', contentMediaType: 'application/octet-stream' },
					name: { type: 'string' },
					aliases: { type: 'string' },
				},
				required: ['emoji', 'name'],
			},
			authRequired: true,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: {
						success: {
							type: 'boolean',
							enum: [true],
						},
					},
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const emoji = await getUploadFormData(
				{
					request: this.request,
				},
				{
					field: 'emoji',
					sizeLimit: settings.get('FileUpload_MaxFileSize'),
				},
			);

			const { fields, fileBuffer, mimetype } = emoji;

			const isUploadable = await Media.isImage(fileBuffer);
			if (!isUploadable) {
				throw new ClientSafeError('emoji-is-not-image', "Emoji file provided cannot be uploaded since it's not an image");
			}

			const [, extension] = mimetype.split('/');
			fields.extension = extension;

			const emojiData = await insertOrUpdateEmoji(this.userId, {
				...fields,
				newFile: true,
				aliases: fields.aliases || '',
				name: fields.name,
				extension: fields.extension,
			});

			await uploadEmojiCustomWithBuffer(this.userId, fileBuffer, mimetype, emojiData);

			return API.v1.success();
		},
	)
	.post(
		'emoji-custom.update',
		{
			summary: 'Update a Custom Emoji',
			tags: ['Custom Emoji'],
			description: `Update a custom emoji. Permission required: \`manage-emoji\`

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|0.74.0            | Added       |`,
			examples: {
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: '[The required "_id" query param is missing.]',
								errorType: 'The required "_id" query param is missing.',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: '[Emoji not found.]',
								errorType: 'Emoji not found.',
							},
						},
					},
				},
			},
			bodyContentType: 'multipart/form-data',
			bodySchema: {
				type: 'object',
				properties: {
					emoji: { type: 'string', contentMediaType: 'application/octet-stream' },
					_id: { type: 'string' },
					name: { type: 'string' },
					aliases: { type: 'string' },
				},
				required: ['_id', 'name'],
			},
			authRequired: true,
			response: {
				200: ajv.compile<void>({
					type: 'object',
					properties: { success: { type: 'boolean', enum: [true] } },
					required: ['success'],
					additionalProperties: false,
				}),
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const emoji = await getUploadFormData(
				{
					request: this.request,
				},
				{ field: 'emoji', sizeLimit: settings.get('FileUpload_MaxFileSize'), fileOptional: true },
			);

			const { fields, fileBuffer, mimetype } = emoji;

			if (!fields._id) {
				throw new ClientSafeError('The required "_id" query param is missing.');
			}

			const emojiToUpdate = await EmojiCustom.findOneById<Pick<IEmojiCustom, 'name' | 'extension'>>(fields._id, {
				projection: { name: 1, extension: 1 },
			});
			if (!emojiToUpdate) {
				throw new ClientSafeError('Emoji not found.');
			}

			const emojiData: EmojiData = {
				previousName: emojiToUpdate.name,
				previousExtension: emojiToUpdate.extension,
				aliases: fields.aliases || '',
				name: fields.name,
				extension: fields.extension,
				_id: fields._id,
				newFile: false,
			};

			const isNewFile = fileBuffer?.length && !!mimetype;
			if (isNewFile) {
				emojiData.newFile = isNewFile;
				const isUploadable = await Media.isImage(fileBuffer);
				if (!isUploadable) {
					throw new ClientSafeError('emoji-is-not-image', "Emoji file provided cannot be uploaded since it's not an image");
				}

				const [, extension] = mimetype.split('/');
				emojiData.extension = extension;
			} else {
				emojiData.extension = emojiToUpdate.extension;
			}

			const updatedEmojiData = await insertOrUpdateEmoji(this.userId, emojiData);
			if (isNewFile) {
				await uploadEmojiCustomWithBuffer(this.userId, fileBuffer, mimetype, updatedEmojiData);
			}
			return API.v1.success();
		},
	)
	.post(
		'emoji-custom.delete',
		{
			summary: 'Delete a Custom Emoji',
			tags: ['Custom Emoji'],
			description: `Delete a custom emoji. Permission required: \`manage-emoji\`

### Changelog
| Version      | Description | 
| ---------------- | ------------|
|0.74.0            | Added       |`,
			examples: {
				body: {
					Example: {
						value: {
							emojiId: '6542e83aa2f73c7460e18efb',
						},
					},
				},
				response: {
					400: {
						'Example 1': {
							value: {
								success: false,
								error: 'The "emojiId" params is required!',
							},
						},
						'Example 2': {
							value: {
								success: false,
								error: 'Invalid emoji [Custom_Emoji_Error_Invalid_Emoji]',
								errorType: 'Custom_Emoji_Error_Invalid_Emoji',
								details: {
									method: 'deleteEmojiCustom',
								},
							},
						},
					},
				},
			},
			authRequired: true,
			body: emojiDeleteBodySchema,
			response: {
				200: emojiCustomDeleteResponseSchema,
				400: validateBadRequestErrorResponse,
				401: validateUnauthorizedErrorResponse,
			},
		},
		async function action() {
			const { emojiId } = this.bodyParams;
			if (!emojiId) {
				return API.v1.failure('The "emojiId" params is required!');
			}

			await deleteEmojiCustom(this.userId, emojiId);

			return API.v1.success();
		},
	);

type EmojiCustomCreateEndpoints = ExtractRoutesFromAPI<typeof emojiCustomCreateEndpoints>;

export type EmojiCustomEndpoints = EmojiCustomCreateEndpoints;

declare module '@rocket.chat/rest-typings' {
	// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type
	interface Endpoints extends EmojiCustomCreateEndpoints {}
}
