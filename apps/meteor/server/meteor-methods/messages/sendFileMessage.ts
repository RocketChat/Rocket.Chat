import { ClientSafeError } from '@rocket.chat/core-services';
import type {
	MessageAttachment,
	FileAttachmentProps,
	IUser,
	IUpload,
	AtLeast,
	FilesAndAttachments,
	IMessage,
	FileProp,
} from '@rocket.chat/core-typings';
import { Rooms, Uploads, Users } from '@rocket.chat/models';
import { ajv } from '@rocket.chat/rest-typings';

import { getFileExtension } from '../../../lib/utils/getFileExtension';
import { isImagePreviewSupported } from '../../../lib/utils/isImagePreviewSupported';
import { canAccessRoomAsync } from '../../lib/authorization/canAccessRoom';
import { callbacks } from '../../lib/callbacks';
import { SystemLogger } from '../../lib/logger/system';
import { FileUpload } from '../../lib/media/file-upload/lib/FileUpload';
import { executeSendMessage } from './sendMessage';

function validateFileRequiredFields(file: Partial<IUpload>): asserts file is AtLeast<IUpload, '_id' | 'name' | 'type' | 'size'> {
	const requiredFields = ['_id', 'name', 'type', 'size'];
	requiredFields.forEach((field) => {
		if (!Object.keys(file).includes(field)) {
			throw new ClientSafeError('error-invalid-file', 'Invalid file');
		}
	});
}

export const parseFileIntoMessageAttachments = async (
	file: Partial<IUpload>,
	roomId: string,
	user: IUser,
): Promise<FilesAndAttachments> => {
	validateFileRequiredFields(file);

	const upload = await Uploads.findOneByIdAndUserIdAndRoomId(file._id, user._id, roomId, { projection: { _id: 1 } });
	if (!upload) {
		throw new ClientSafeError('error-invalid-file', 'Invalid file', {
			method: 'sendFileMessage',
		});
	}

	const safeMetadata = {
		...(typeof file.name === 'string' && { name: file.name }),
		...(typeof file.description === 'string' && { description: file.description }),
		...(typeof file.typeGroup === 'string' && { typeGroup: file.typeGroup }),
		...(file.content && typeof file.content === 'object' && { content: file.content }),
	};

	await Uploads.updateFileMetadata(file._id, user._id, safeMetadata);

	const fileUrl = FileUpload.getPath(`${file._id}/${encodeURI(file.name || '')}`);

	const attachments: MessageAttachment[] = [];

	const files: FileProp[] = [
		{
			_id: file._id,
			name: file.name || '',
			type: file.type || 'file',
			size: file.size || 0,
			format: file.identify?.format || '',
			typeGroup: file.typeGroup,
		},
	];

	if (isImagePreviewSupported(file.type as string)) {
		const attachment: FileAttachmentProps = {
			title: file.name,
			type: 'file',
			image_alt: file?.description,
			title_link: fileUrl,
			title_link_download: true,
			image_url: fileUrl,
			image_type: file.type as string,
			image_size: file.size,
			fileId: file._id,
		};

		if (file.identify?.size) {
			attachment.image_dimensions = file.identify.size;
		}

		try {
			attachment.image_preview = await FileUpload.resizeImagePreview(file);
			const thumbResult = await FileUpload.createImageThumbnail(file);
			if (thumbResult) {
				const { data: thumbBuffer, width, height, thumbFileType, thumbFileName, originalFileId } = thumbResult;
				const thumbnail = await FileUpload.uploadImageThumbnail(
					{
						thumbFileName,
						thumbFileType,
						originalFileId,
					},
					thumbBuffer,
					roomId,
					user._id,
				);
				const thumbUrl = FileUpload.getPath(`${thumbnail._id}/${encodeURI(file.name || '')}`);
				attachment.image_url = thumbUrl;
				attachment.image_type = thumbnail.type;
				attachment.image_dimensions = {
					width,
					height,
				};
				files.push({
					_id: thumbnail._id,
					name: thumbnail.name || '',
					type: thumbnail.type || 'file',
					size: thumbnail.size || 0,
					format: thumbnail.identify?.format || '',
					typeGroup: thumbnail.typeGroup || '',
				});
			}
		} catch (err) {
			SystemLogger.error({ err });
		}
		attachments.push(attachment);
	} else if (/^audio\/.+/.test(file.type as string)) {
		const attachment: FileAttachmentProps = {
			title: file.name,
			type: 'file',
			description: file.description,
			title_link: fileUrl,
			title_link_download: true,
			audio_url: fileUrl,
			audio_type: file.type as string,
			audio_size: file.size,
			fileId: file._id,
		};
		attachments.push(attachment);
	} else if (/^video\/.+/.test(file.type as string)) {
		const attachment: FileAttachmentProps = {
			title: file.name,
			type: 'file',
			description: file.description,
			title_link: fileUrl,
			title_link_download: true,
			video_url: fileUrl,
			video_type: file.type as string,
			video_size: file.size as number,
			fileId: file._id,
		};
		attachments.push(attachment);
	} else {
		const attachment = {
			title: file.name,
			type: 'file',
			format: getFileExtension(file.name),
			description: file.description,
			title_link: fileUrl,
			title_link_download: true,
			size: file.size as number,
			fileId: file._id,
		};
		attachments.push(attachment);
	}
	return { files, attachments };
};

export const fileMessageDataSchema = {
	type: 'object',
	properties: {
		avatar: { type: 'string' },
		emoji: { type: 'string' },
		alias: { type: 'string' },
		groupable: { type: 'boolean' },
		msg: { type: 'string' },
		tmid: { type: 'string' },
		customFields: { type: 'string' },
		t: { type: 'string' },
		content: {
			type: 'object',
			properties: { algorithm: { type: 'string' }, ciphertext: { type: 'string' } },
			required: ['algorithm', 'ciphertext'],
		},
	},
	additionalProperties: false,
};

const isFileMessageData = ajv.compile(fileMessageDataSchema);

export const sendFileMessage = async (
	userId: string,
	{
		roomId,
		file,
		msgData,
		mediaGroupId,
	}: {
		roomId: string;
		file: Partial<IUpload>;
		msgData?: Record<string, any>;
		/** The main message of the group the file belongs to, which already notified about it. */
		mediaGroupId?: IMessage['_id'];
	},
): Promise<boolean> => {
	const user = await Users.findOneById(userId, { projection: { services: 0 } });

	if (!user) {
		throw new ClientSafeError('error-invalid-user', 'Invalid user', {
			method: 'sendFileMessage',
		} as any);
	}

	const room = await Rooms.findOneById(roomId);
	if (!room) {
		return false;
	}

	if (user?.type !== 'app' && !(await canAccessRoomAsync(room, user))) {
		return false;
	}

	if (msgData != null && !isFileMessageData(msgData)) {
		throw new ClientSafeError('error-invalid-arguments', 'Invalid arguments', {
			method: 'sendFileMessage',
		});
	}

	const data = {
		rid: roomId,
		ts: new Date(),
		...(msgData as Partial<IMessage>),
		...(msgData?.customFields && { customFields: JSON.parse(msgData.customFields) }),
		msg: msgData?.msg ?? '',
		groupable: msgData?.groupable ?? false,
		...(mediaGroupId && { mediaGroupId, groupable: true }),
	};

	const { files, attachments } = await parseFileIntoMessageAttachments(file, roomId, user);
	data.file = files[0];
	data.files = files;
	data.attachments = attachments;

	const msg = await executeSendMessage(userId, data, mediaGroupId ? { options: { skipNotifications: true, skipUnread: true } } : undefined);

	callbacks.runAsync('afterFileUpload', { user, room, message: msg });

	// oxlint-disable-next-line typescript/no-unsafe-return -- executeSendMessage result is untyped (any)
	return msg;
};
