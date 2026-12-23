import { MAX_MULTIPLE_UPLOADED_FILES } from '../../../../lib/constants';
import { t } from '../../../../lib/i18n';
import { encryptUpload } from '../../e2ee/encryptUpload';
import { isPrivateMatrixRoom, matrixMediaLimit, resolveMatrixRoom } from '../../e2ee/matrix/MatrixClient';
import { inspectMatrixUpload, MatrixMediaError } from '../../e2ee/matrix/MatrixMedia';
import { settings } from '../../settings';
import { dispatchToastMessage } from '../../toast';
import { getImageDimensions } from '../../utils/getImageDimensions';
import type { ChatAPI } from '../ChatAPI';

export const uploadFiles = async (
	chat: ChatAPI,
	{ files, resetFileInput, voice = false }: { files: readonly File[]; resetFileInput?: () => void; voice?: boolean },
): Promise<void> => {
	const uploadsStore = chat.composer?.uploads;
	if (!uploadsStore) {
		throw new Error('No uploads store found in composer');
	}

	const mergedFilesLength = files.length + uploadsStore.get().length;
	if (mergedFilesLength > MAX_MULTIPLE_UPLOADED_FILES) {
		return dispatchToastMessage({
			type: 'error',
			message: t('You_cant_upload_more_than__count__files', { count: MAX_MULTIPLE_UPLOADED_FILES }),
		});
	}

	const room = await chat.data.getRoom();

	try {
		if (await resolveMatrixRoom(room)) {
			const limit = matrixMediaLimit();
			for (const file of files) inspectMatrixUpload(file, voice, limit);
			resetFileInput?.();
			if (chat.composer?.uploads !== uploadsStore) return;
			for (const file of files) uploadsStore.stageMatrix(file, voice);
			chat.composer.focus();
			return;
		}
		if (chat.tmid && isPrivateMatrixRoom(room)) {
			const root = await chat.data.findMessageByID(chat.tmid);
			if (
				!root ||
				root._id !== chat.tmid ||
				root.rid !== room._id ||
				root.tmid ||
				root._hidden ||
				root.temp ||
				root.t === 'e2e' ||
				root.content?.algorithm === 'm.megolm.v1.aes-sha2'
			)
				throw new Error('Invalid clear Matrix thread');
		}
	} catch (error) {
		resetFileInput?.();
		return dispatchToastMessage({
			type: 'error',
			message: error instanceof MatrixMediaError ? t('Federation_Matrix_Media_unsupported') : t('Federation_Matrix_Media_check_failed'),
		});
	}

	if (room.encrypted && !settings.peek('E2E_Allow_Unencrypted_Messages') && !settings.peek('E2E_Enable_Encrypt_Files')) {
		return dispatchToastMessage({
			type: 'error',
			message: t('You_cant_send_unencrypted_files_in_an_encrypted_room'),
		});
	}

	const uploadFile = async (file: File) => {
		Object.defineProperty(file, 'name', {
			writable: true,
			value: file.name,
		});

		const encryption = await chat.delivery.getFileEncryption(room._id).catch(() => undefined);

		if (encryption === undefined) {
			dispatchToastMessage({
				type: 'error',
				message: t('Error_encrypting_file'),
			});
			return;
		}

		if (!encryption || !settings.peek('E2E_Enable_Encrypt_Files')) {
			await uploadsStore.send(file);
			return;
		}

		// Measured while the bytes are at hand: a file restored in the composer later has none.
		const [encryptedFile, imageDimensions] = await Promise.all([
			encryptUpload(file),
			file.type.startsWith('image/') ? getImageDimensions(file).catch(() => undefined) : undefined,
		]);

		if (!encryption.isReady() || !encryptedFile) {
			dispatchToastMessage({
				type: 'error',
				message: t('Error_encrypting_file'),
			});
			return;
		}

		const fileContentData = {
			type: file.type,
			typeGroup: file.type.split('/')[0],
			name: file.name,
			encryption: {
				key: encryptedFile.key,
				iv: encryptedFile.iv,
			},
			hashes: {
				sha256: encryptedFile.hash,
			},
		};

		const fileContent = {
			raw: fileContentData,
			encrypted: await encryption.encryptMessageContent(fileContentData),
		};

		await uploadsStore.send(encryptedFile.file, { rawFile: file, fileContent, encryptedFile, imageDimensions });
	};

	resetFileInput?.();
	chat?.action.performContinuously('uploading');

	try {
		await Promise.allSettled(files.map((file) => uploadFile(file)));
	} finally {
		chat.composer?.focus();
	}
};
