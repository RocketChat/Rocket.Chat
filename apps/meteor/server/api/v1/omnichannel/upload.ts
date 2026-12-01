import type { IMessage } from '@rocket.chat/core-typings';
import { LivechatVisitors, LivechatRooms } from '@rocket.chat/models';
import { ajv, validateForbiddenErrorResponse } from '@rocket.chat/rest-typings';

import { API } from '../..';
import { FileUpload } from '../../../lib/media/file-upload';
import { fileUploadIsValidContentType } from '../../../lib/utils/restrictions';
import { sendFileLivechatMessage } from '../../../meteor-methods/omnichannel/sendFileLivechatMessage';
import { settings } from '../../../settings';
import { MultipartUploadHandler } from '../../lib/MultipartUploadHandler';

API.v1.post(
	'livechat/upload/:rid',
	{
		authRequired: false,
		response: {
			200: ajv.compile<(Partial<IMessage> & { newRoom: boolean; showConnecting: boolean }) | false>({
				anyOf: [
					{
						type: 'object',
						description: 'The file message the visitor sent; only the routing flags when an app prevented the message',
						properties: {
							success: { type: 'boolean', enum: [true] },
							newRoom: { type: 'boolean' },
							showConnecting: { type: 'boolean' },
						},
						required: ['success', 'newRoom', 'showConnecting'],
						additionalProperties: true,
					},
					{ const: false, description: 'The visitor or the room went away before the message was sent' },
				],
			}),
			400: ajv.compile<{ success: false; reason: string } | { success: false; error?: string; errorType?: string; stack?: string }>({
				anyOf: [
					{
						type: 'object',
						properties: { success: { type: 'boolean', enum: [false] }, reason: { type: 'string' } },
						required: ['success', 'reason'],
						additionalProperties: false,
					},
					{ $ref: 'BadRequestError' },
				],
			}),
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

		const uploadedFile = await fileStore.insert(details, file.tempFilePath);
		if (!uploadedFile) {
			return API.v1.failure('Invalid file');
		}

		uploadedFile.description = fields.description;

		delete fields.description;

		return API.v1.success(await sendFileLivechatMessage({ roomId: this.urlParams.rid, visitorToken, file: uploadedFile, msgData: fields }));
	},
);
