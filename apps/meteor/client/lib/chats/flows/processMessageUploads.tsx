import type { FileAttachmentProps, IMessage, IUploadToConfirm } from '@rocket.chat/core-typings';
import type { FileEncryption } from '@rocket.chat/ddp-client/e2ee';
import type { RoomsMediaConfirmProps } from '@rocket.chat/rest-typings';
import { GenericModal } from '@rocket.chat/ui-client';

import { getFileExtension } from '../../../../lib/utils/getFileExtension';
import type { ChatAPI, UploadsAPI } from '../ChatAPI';
import { isEncryptedUpload, type EncryptedUpload } from '../Upload';

const getAttachmentForFile = (fileToUpload: EncryptedUpload): FileAttachmentProps => {
	const attachment: FileAttachmentProps = {
		title: fileToUpload.file.name,
		type: 'file',
		title_link: fileToUpload.url,
		title_link_download: true,
		encryption: {
			key: fileToUpload.encryptedFile.key,
			iv: fileToUpload.encryptedFile.iv,
		},
		hashes: {
			sha256: fileToUpload.encryptedFile.hash,
		},
		fileId: fileToUpload.id,
	};

	const fileType = fileToUpload.file.type.match(/^(image|audio|video)\/.+/)?.[1] as 'image' | 'audio' | 'video' | undefined;

	if (!fileType) {
		return {
			...attachment,
			size: fileToUpload.file.size,
			format: getFileExtension(fileToUpload.file.name),
		};
	}

	return {
		...attachment,
		[`${fileType}_url`]: fileToUpload.url,
		[`${fileType}_type`]: fileToUpload.file.type,
		[`${fileType}_size`]: fileToUpload.file.size,
		...(fileType === 'image' && {
			image_dimensions: fileToUpload.imageDimensions,
			image_alt: fileToUpload.altText,
		}),
	};
};

const getEncryptedContent = async (filesToUpload: readonly EncryptedUpload[], encryption: FileEncryption, msg: string) => {
	const attachments: FileAttachmentProps[] = [];

	const arrayOfFiles = await Promise.all(
		filesToUpload.map(async (fileToUpload) => {
			attachments.push(getAttachmentForFile(fileToUpload));

			const file = {
				_id: fileToUpload.id,
				name: fileToUpload.file.name,
				type: fileToUpload.file.type,
				size: fileToUpload.file.size,
				format: getFileExtension(fileToUpload.file.name),
			};

			return file;
		}),
	);

	return encryption.encryptMessageContent({
		attachments,
		files: arrayOfFiles,
		file: arrayOfFiles[0],
		msg,
	});
};

async function continueSendingMessage({ delivery, services }: ChatAPI, store: UploadsAPI, message: IMessage) {
	const { msg, rid, tmid } = message;
	const encryption = await delivery.getFileEncryption(rid);
	const shouldConvertSentMessages = await encryption?.shouldConvertSentMessages({ msg });
	const filesToUpload = store.get();

	const confirmFilesQueue: (IUploadToConfirm & {
		composedMessage: RoomsMediaConfirmProps;
	})[] = [];

	const validFiles = filesToUpload.filter((file) => !file.error);

	for (const upload of validFiles) {
		if (!upload.url || !upload.id) {
			continue;
		}

		/**
		 * The first message will keep the composedMessage,
		 * subsequent messages will have a empty text
		 * */
		const currentMsg = upload === validFiles[0] ? msg : '';

		let content;
		if (!encryption || !isEncryptedUpload(upload)) {
			confirmFilesQueue.push({
				_id: upload.id,
				name: upload.file.name,
				composedMessage: { tmid, msg: currentMsg, fileName: upload.file.name, description: upload.altText || undefined },
			});
			continue;
		}

		const fileContent = await encryption.encryptMessageContent(upload.metadataForEncryption);

		if (shouldConvertSentMessages) {
			content = await getEncryptedContent([upload], encryption, currentMsg);
		}

		const composedMessage = {
			tmid,
			content,
			t: 'e2e',
			msg: '',
			fileContent,
		} as const;

		confirmFilesQueue.push({ _id: upload.id, name: upload.file.name, content: fileContent, composedMessage });
	}

	try {
		store.setProcessingUploads(true);
		for (const fileToConfirm of confirmFilesQueue) {
			await delivery.confirmFile(rid, fileToConfirm._id, fileToConfirm.composedMessage);
			store.removeUpload(fileToConfirm._id);
		}
	} catch (error: unknown) {
		services.dispatchToastMessage({ type: 'error', message: error });
	} finally {
		store.setProcessingUploads(false);
	}

	return true;
}

export const processMessageUploads = async (chat: ChatAPI, message: IMessage): Promise<boolean> => {
	const store = chat.composer?.uploads;

	if (!store || chat.currentEditingMessage.getMID()) {
		return false;
	}

	const filesToUpload = store.get();

	if (filesToUpload.length === 0) {
		return false;
	}

	const failedUploads = filesToUpload.filter((upload) => upload.error);

	if (!failedUploads.length) {
		return continueSendingMessage(chat, store, message);
	}

	const allUploadsFailed = failedUploads.length === filesToUpload.length;

	const { setModal, t } = chat.services;
	const closeModal = () => setModal(null);

	return new Promise((resolve) => {
		const sendRemainingUploads = () => {
			closeModal();
			failedUploads.forEach((upload) => store.removeUpload(upload.id));
			resolve(continueSendingMessage(chat, store, message));
		};

		setModal(
			<GenericModal
				variant='warning'
				title={allUploadsFailed ? t('Warning') : t('Are_you_sure')}
				confirmText={allUploadsFailed ? t('Ok') : t('Send_anyway')}
				cancelText={allUploadsFailed ? undefined : t('Cancel')}
				onConfirm={allUploadsFailed ? closeModal : sendRemainingUploads}
				onCancel={allUploadsFailed ? undefined : closeModal}
				onClose={closeModal}
			>
				{t('__count__files_failed_to_upload', {
					count: failedUploads.length,
					...(failedUploads.length === 1 && { name: failedUploads[0].file.name }),
				})}
			</GenericModal>,
		);
	});
};
