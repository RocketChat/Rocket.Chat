import type { IMessage } from '@rocket.chat/core-typings';
import { GenericModal } from '@rocket.chat/ui-client';

import type { ChatAPI } from '../ChatAPI';

export const processTooLongMessage = async (chat: ChatAPI, { msg }: Pick<IMessage, 'msg'>): Promise<boolean> => {
	const { dispatchToastMessage, getSetting, getUser, setModal, t } = chat.services;
	const maxAllowedSize = getSetting('Message_MaxAllowedSize', 0);

	if (msg.length <= maxAllowedSize) {
		return false;
	}
	const fileUploadsEnabled = getSetting('FileUpload_Enabled', false);
	const convertLongMessagesToAttachment = getSetting('Message_AllowConvertLongMessagesToAttachment', false);

	if (chat.currentEditingMessage.getMID() || !fileUploadsEnabled || !convertLongMessagesToAttachment) {
		dispatchToastMessage({ type: 'error', message: new Error(t('Message_too_long')) });
		chat.composer?.setText(msg);
		return true;
	}

	await new Promise<void>((resolve) => {
		const onConfirm = async (): Promise<void> => {
			const contentType = 'text/plain';
			const messageBlob = new Blob([msg], { type: contentType });
			const fileName = `${getUser()?.username ?? 'anonymous'} - ${new Date().toString()}.txt`; // TODO: proper naming and formatting
			const file = new File([messageBlob], fileName, {
				type: contentType,
				lastModified: Date.now(),
			});

			chat.composer?.clear();
			setModal(null);
			await chat.flows.uploadFiles({ files: [file] });

			resolve();
		};

		const onClose = (): void => {
			setModal(null);
			resolve();
		};

		setModal(
			<GenericModal title={t('Message_too_long')} onConfirm={onConfirm} onClose={onClose} onCancel={onClose} variant='warning'>
				{t('Send_it_as_attachment_instead_question')}
			</GenericModal>,
		);
	});

	return true;
};
