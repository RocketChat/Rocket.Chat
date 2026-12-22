import type { FileAttachmentProps, IMessage, IUploadToConfirm } from '@rocket.chat/core-typings';
import type { RoomsMediaConfirmGroupProps, RoomsMediaConfirmProps } from '@rocket.chat/rest-typings';
import { imperativeModal, GenericModal } from '@rocket.chat/ui-client';

import { t } from '../../../../lib/i18n';
import { getFileExtension } from '../../../../lib/utils/getFileExtension';
import { isImagePreviewSupported } from '../../../../lib/utils/isImagePreviewSupported';
import { e2e } from '../../e2ee/rocketchat.e2e';
import type { E2ERoom } from '../../e2ee/rocketchat.e2e.room';
import { sdk } from '../../SDKClient';
import { dispatchToastMessage } from '../../toast';
import type { ChatAPI, UploadsAPI } from '../ChatAPI';
import { isEncryptedUpload, type EncryptedUpload, type Upload } from '../Upload';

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

const getMediaGroupType = (uploads: readonly Upload[]): RoomsMediaConfirmGroupProps['mediaGroupType'] =>
	uploads.every(({ file }) => isImagePreviewSupported(file.type)) ? 'album' : 'files';

async function continueSendingMessage(store: UploadsAPI, message: IMessage) {
	const { msg, rid, tmid } = message;
	const encryption = await delivery.getFileEncryption(rid);
	const shouldConvertSentMessages = await encryption?.shouldConvertSentMessages({ msg });
	const filesToUpload = store.get();

	const confirmFilesQueue: (IUploadToConfirm & {
		composedMessage: RoomsMediaConfirmProps;
	})[] = [];

	const validFiles = filesToUpload.filter((file) => !file.error && file.url && file.id);
	const isGroup = validFiles.length > 1;
	const isEncrypted = !!e2eRoom && validFiles.some(isEncryptedUpload);

	for (const upload of validFiles) {
		// The text of a group goes in its main message.
		const currentMsg = isGroup ? '' : msg;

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

		if (isGroup) {
			const { files: sentFiles } = await sdk.rest.post(`/v1/rooms.mediaConfirmGroup/${rid}`, {
				mediaGroupType: getMediaGroupType(validFiles),
				tmid,
				...(isEncrypted
					? { t: 'e2e', msg: '', content: shouldConvertSentMessages ? await e2eRoom.encryptMessageContent({ msg }) : undefined }
					: { msg }),
				files: confirmFilesQueue.map(({ _id, composedMessage: { content, fileName, description, fileContent } }) => ({
					_id,
					content,
					fileName,
					description,
					fileContent,
				})),
			});

			const sentFileIds = new Set(sentFiles.flatMap(({ files = [] }) => files.map(({ _id }) => _id)));
			confirmFilesQueue.filter(({ _id }) => sentFileIds.has(_id)).forEach(({ _id }) => store.removeUpload(_id));

			const failedCount = confirmFilesQueue.length - sentFiles.length;
			if (failedCount > 0) {
				dispatchToastMessage({ type: 'error', message: t('Files_not_sent', { count: failedCount }) });
			}
			return true;
		}

		for (const fileToConfirm of confirmFilesQueue) {
			await sdk.rest.post(`/v1/rooms.mediaConfirm/${rid}/${fileToConfirm._id}`, fileToConfirm.composedMessage);
			store.removeUpload(fileToConfirm._id);
		}
	} catch (error: unknown) {
		dispatchToastMessage({ type: 'error', message: error });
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
		return continueSendingMessage(chat.delivery, store, message);
	}

	const allUploadsFailed = failedUploads.length === filesToUpload.length;

	return new Promise((resolve) => {
		imperativeModal.open({
			component: GenericModal,
			props: {
				variant: 'warning',
				children: t('__count__files_failed_to_upload', {
					count: failedUploads.length,
					...(failedUploads.length === 1 && { name: failedUploads[0].file.name }),
				}),
				...(allUploadsFailed && {
					title: t('Warning'),
					confirmText: t('Ok'),
					onConfirm: () => {
						imperativeModal.close();
					},
				}),
				...(!allUploadsFailed && {
					title: t('Are_you_sure'),
					confirmText: t('Send_anyway'),
					cancelText: t('Cancel'),
					onConfirm: () => {
						imperativeModal.close();
						failedUploads.forEach((upload) => store.removeUpload(upload.id));
						resolve(continueSendingMessage(chat.delivery, store, message));
					},
					onCancel: () => {
						imperativeModal.close();
					},
				}),
				onClose: () => {
					imperativeModal.close();
				},
			},
		});
	});
};
