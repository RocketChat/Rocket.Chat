import type { IMessage } from '@rocket.chat/core-typings';
import { LivechatVisitors, LivechatRooms } from '@rocket.chat/models';
import { ajv, validateBadRequestErrorResponse, validateForbiddenErrorResponse } from '@rocket.chat/rest-typings';
import * as z from 'zod';

import { API } from '../..';
import { FileUpload } from '../../../lib/media/file-upload';
import { fileUploadIsValidContentType } from '../../../lib/utils/restrictions';
import { sendFileLivechatMessage } from '../../../meteor-methods/omnichannel/sendFileLivechatMessage';
import { settings } from '../../../settings';
import { documentedParameters } from '../../lib/documentedParameters';
import { MultipartUploadHandler } from '../../lib/MultipartUploadHandler';

API.v1.post(
	'livechat/upload/:rid',
	{
		summary: 'Upload Files to Room',
		tags: ['Omnichannel Rooms'],
		description: 'Upload files to an Omnichannel room.',
		examples: {
			body: {
				'Example 1': {
					value: {
						file: '/home/rodriq/Desktop/cod.png',
						description: 'image file description here',
					},
				},
			},
			response: {
				200: {
					'Success Example': {
						value: {
							_id: 'CeswhhAKTQMsnEbc8',
							rid: 'cbjQCtywHbuTYzmLx',
							msg: '',
							token: '932a1c3019aeeaa9b687bb04b979d',
							file: {
								_id: 'uredcLri4GdehDQnD',
								name: 'globe.png',
								type: 'image/png',
							},
							attachments: [
								{
									ts: '1970-01-01T00:00:00.000Z',
									title: 'globe.png',
									title_link: '/file-upload/uredcLri4GdehDQnD/globe.png',
									title_link_download: true,
									image_dimensions: {
										width: 1746,
										height: 1624,
									},
									image_preview: '/9j/2wBDAAYEBQYFBAYGzMKHSdwCQf2EhyBetVviuOVGrulRJ9NsHpQPgQH/9k=',
									image_url: '/file-upload/uredcLri4GdehDQnD/globe.png',
									image_type: 'image/png',
									image_size: 562975,
									type: 'file',
									description: 'Here is the file',
									descriptionMd: [
										{
											type: 'PARAGRAPH',
											value: [
												{
													type: 'PLAIN_TEXT',
													value: 'Here is the file',
												},
											],
										},
									],
								},
							],
							alias: 'James',
							ts: '2023-03-21T16:21:39.131Z',
							u: {
								_id: '6410766605957d866e0fcf37',
								username: 'guest-3',
								name: 'James',
							},
							_updatedAt: '2023-03-21T16:21:39.173Z',
							urls: [],
							mentions: [],
							channels: [],
							newRoom: false,
							showConnecting: false,
							success: true,
						},
					},
				},
				403: {
					'Example 1': {
						value: {
							success: false,
							error: 'forbidden',
						},
					},
				},
			},
		},
		params: documentedParameters({ rid: z.string().describe('The room ID.') }),
		bodyContentType: 'multipart/form-data',
		bodySchema: {
			type: 'object',
			properties: {
				file: { type: 'string', contentMediaType: 'application/octet-stream', description: 'The file to be uploaded.' },
				description: { type: 'string', description: 'The file description.' },
			},
			required: ['file'],
		},
		authRequired: false,
		response: {
			200: ajv.compile<Partial<IMessage> & { newRoom: boolean; showConnecting: boolean }>({
				type: 'object',
				description: 'The file message the visitor sent',
				properties: {
					success: { type: 'boolean', enum: [true] },
					newRoom: { type: 'boolean' },
					showConnecting: { type: 'boolean' },
				},
				required: ['success', 'newRoom', 'showConnecting'],
				additionalProperties: true,
			}),
			400: validateBadRequestErrorResponse,
			403: validateForbiddenErrorResponse,
		},
	},
	async function action() {
		const visitorToken = this.request.headers.get('x-visitor-token');
		if (!visitorToken) {
			return API.v1.forbidden();
		}

		const canUpload = settings.get<boolean>('Livechat_fileupload_enabled') && settings.get<boolean>('FileUpload_Enabled');

		if (!canUpload) {
			return API.v1.failure({
				reason: 'error-file-upload-disabled',
			});
		}

		const visitor = await LivechatVisitors.getVisitorByToken(visitorToken, {});

		if (!visitor) {
			return API.v1.forbidden();
		}

		const room = await LivechatRooms.findOneOpenByRoomIdAndVisitorToken(this.urlParams.rid, visitorToken);
		if (!room) {
			return API.v1.forbidden();
		}

		const maxFileSize = settings.get<number>('FileUpload_MaxFileSize') || 104857600;

		const { file, fields } = await MultipartUploadHandler.parseRequest(this.request, {
			field: 'file',
			maxSize: maxFileSize > -1 ? maxFileSize : undefined,
		});

		if (!file) {
			return API.v1.failure({
				reason: 'error-no-file-uploaded',
			});
		}

		if (!fileUploadIsValidContentType(file.mimetype)) {
			return API.v1.failure({
				reason: 'error-type-not-allowed',
			});
		}

		const fileStore = FileUpload.getStore('Uploads');

		const details = {
			name: file.filename,
			size: file.size,
			type: file.mimetype,
			rid: this.urlParams.rid,
			visitorToken,
		};

		const uploadedFile = await fileStore.insert(details, file.tempFilePath).catch(async (error: unknown) => {
			// Guest cleanup can block insertion before the store consumes the parsed file.
			await MultipartUploadHandler.cleanup(file.tempFilePath);
			throw error;
		});
		if (!uploadedFile) {
			return API.v1.failure('Invalid file');
		}

		uploadedFile.description = fields.description;

		delete fields.description;

		const result = await sendFileLivechatMessage({ roomId: this.urlParams.rid, visitorToken, file: uploadedFile, msgData: fields });
		return result === false ? API.v1.forbidden() : API.v1.success(result);
	},
);
