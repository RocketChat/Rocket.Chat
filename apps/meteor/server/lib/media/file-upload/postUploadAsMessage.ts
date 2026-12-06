import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IRoom, IUpload, IUser } from '@rocket.chat/core-typings';
import { Messages, Uploads } from '@rocket.chat/models';

import { sendFileMessage } from '../../../meteor-methods/messages/sendFileMessage';
import { settings } from '../../../settings';
import { applyAirGappedRestrictionsValidation } from '../../cloud/license/airGappedRestrictionsWrapper';

export type UploadMessageParams = {
	description?: string;
	fileName?: string;
	fileContent?: IUpload['content'];
	/** Any other field becomes a field of the message. */
	[messageField: string]: unknown;
};

/**
 * Posts a temporary upload of the user as a message in the upload's room, then keeps the upload for good.
 * Resolves to the message, or `null` when the user can no longer see it.
 */
export const postUploadAsMessage = async (
	userId: IUser['_id'],
	rid: IRoom['_id'],
	fileId: IUpload['_id'],
	params: UploadMessageParams,
): Promise<IMessage | null> => {
	const file = await Uploads.findOneByIdAndUserIdAndRoomId(fileId, userId, rid);

	if (!file) {
		throw new ClientSafeError('invalid-file');
	}

	if ((params.description?.length ?? 0) > settings.get<number>('Message_MaxAllowedSize')) {
		throw new ClientSafeError('error-message-size-exceeded');
	}

	const msgData = { ...params };

	file.description = msgData.description;
	delete msgData.description;

	if (msgData.fileName) {
		file.name = msgData.fileName;
		delete msgData.fileName;
	}

	if (msgData.fileContent) {
		file.content = msgData.fileContent;
		delete msgData.fileContent;
	}

	await applyAirGappedRestrictionsValidation(() => sendFileMessage(userId, { roomId: rid, file, msgData }));

	await Uploads.confirmTemporaryFile(fileId, userId);

	return Messages.getMessageByFileIdAndUsername(file._id, userId);
};
