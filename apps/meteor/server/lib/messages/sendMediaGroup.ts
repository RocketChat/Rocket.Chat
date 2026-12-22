import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { Messages, Uploads } from '@rocket.chat/models';
import type { RoomsMediaConfirmGroupProps } from '@rocket.chat/rest-typings';
import { isTruthy } from '@rocket.chat/tools';

import { getFileExtension } from '../../../lib/utils/getFileExtension';
import { sendFileMessage } from '../../meteor-methods/messages/sendFileMessage';
import { executeSendMessage } from '../../meteor-methods/messages/sendMessage';
import { settings } from '../../settings';
import { SystemLogger } from '../logger/system';
import { deleteMessage } from './deleteMessage';

const getUploads = (user: IUser, rid: IRoom['_id'], files: RoomsMediaConfirmGroupProps['files']) =>
	Promise.all(
		files.map(async ({ _id, fileName, description, fileContent }) => {
			const upload = await Uploads.findOneByIdAndUserIdAndRoomId(_id, user._id, rid);
			const name = fileName || upload?.name;

			if (!upload || !name || !upload.type || upload.size === undefined) {
				throw new ClientSafeError('invalid-file');
			}

			if ((description?.length ?? 0) > settings.get<number>('Message_MaxAllowedSize')) {
				throw new ClientSafeError('error-message-size-exceeded');
			}

			return { ...upload, name, type: upload.type, size: upload.size, description, content: fileContent ?? upload.content };
		}),
	);

/**
 * Sends uploaded files as one: a main message with the caption, if any, followed by a message for each file.
 * Nothing is sent when any of the files is invalid. A file that fails later is left out of the result.
 */
export const sendMediaGroup = async (
	user: IUser,
	rid: IRoom['_id'],
	{ files, mediaGroupType, msg = '', tmid, t, content }: RoomsMediaConfirmGroupProps,
): Promise<{ message: IMessage; files: IMessage[] }> => {
	if (new Set(files.map(({ _id }) => _id)).size !== files.length) {
		throw new ClientSafeError('invalid-file');
	}

	const uploads = await getUploads(user, rid, files);

	const message: IMessage | undefined = await executeSendMessage(
		user._id,
		{ rid, msg, mediaGroupType, ...(tmid && { tmid }), ...(t && { t }), ...(content && { content }) },
		{
			options: { mediaGroupFiles: uploads.map(({ _id, name, type, size }) => ({ _id, name, type, size, format: getFileExtension(name) })) },
		},
	);
	if (!message) {
		throw new ClientSafeError('error-action-not-allowed', 'Not allowed');
	}

	const sentFiles: IMessage[] = [];
	let failure: unknown;

	for (const [index, file] of uploads.entries()) {
		const { content: fileMessageContent } = files[index];

		try {
			const sent = await sendFileMessage(user._id, {
				roomId: rid,
				file,
				msgData: {
					...(message.tmid && { tmid: message.tmid }),
					...(t && { t }),
					...(fileMessageContent && { content: fileMessageContent }),
				},
				mediaGroupId: message._id,
			});
			if (!sent) {
				throw new ClientSafeError('error-action-not-allowed', 'Not allowed');
			}

			await Uploads.confirmTemporaryFile(file._id, user._id);
			sentFiles.push(...[await Messages.getMessageByFileIdAndUsername(file._id, user._id)].filter(isTruthy));
		} catch (err) {
			SystemLogger.error({ msg: 'Failed to send a file of a media group', err, fileId: file._id });
			failure = err;
		}
	}

	if (!sentFiles.length) {
		await deleteMessage(message, user, { asPartOfMediaGroup: true });
		throw failure;
	}

	return { message, files: sentFiles };
};
