import type { IRoom } from '@rocket.chat/core-typings';
import { isPrivateMatrixRoom, matrixMediaLimit, resolveMatrixRoom } from '@rocket.chat/e2ee-matrix/MatrixClient';
import { inspectMatrixUpload, MatrixMediaError } from '@rocket.chat/e2ee-matrix/MatrixMediaContent';

import { t } from '../../../../lib/i18n';
import { MEGOLM_ALGORITHM } from '../../../../lib/isMatrixEncryptedMessage';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI, UploadsAPI } from '../ChatAPI';

const checkClearThread = async (chat: ChatAPI, room: IRoom, tmid: string) => {
	const root = await chat.data.findMessageByID(tmid);
	if (
		!root ||
		root._id !== tmid ||
		root.rid !== room._id ||
		root.tmid ||
		root._hidden ||
		root.temp ||
		root.t === 'e2e' ||
		root.content?.algorithm === MEGOLM_ALGORITHM
	) {
		throw new Error('Invalid clear Matrix thread');
	}
};

export const stageMatrixFiles = async (
	chat: ChatAPI,
	room: IRoom,
	uploads: UploadsAPI,
	{ files, voice }: { files: readonly File[]; voice: boolean },
): Promise<boolean> => {
	try {
		if (await resolveMatrixRoom(room)) {
			const limit = matrixMediaLimit();
			for (const file of files) inspectMatrixUpload(file, voice, limit);
			if (chat.composer?.uploads !== uploads) return true;
			for (const file of files) uploads.stageMatrix(file, voice);
			chat.composer.focus();
			return true;
		}
		if (chat.tmid && isPrivateMatrixRoom(room)) await checkClearThread(chat, room, chat.tmid);
		return false;
	} catch (error) {
		dispatchToastMessage({
			type: 'error',
			message: error instanceof MatrixMediaError ? t('Federation_Matrix_Media_unsupported') : t('Federation_Matrix_Media_check_failed'),
		});
		return true;
	}
};
