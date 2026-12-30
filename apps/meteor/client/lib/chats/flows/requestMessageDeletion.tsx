import type { IMessage } from '@rocket.chat/core-typings';

import DeleteMessageConfirmModal from '../../../views/room/modals/DeleteMessageConfirmModal';
import type { ChatAPI } from '../ChatAPI';

export const requestMessageDeletion = async (chat: ChatAPI, message: IMessage): Promise<void> => {
	const { dispatchToastMessage, setModal, t } = chat.services;

	if (!(await chat.data.canDeleteMessage(message))) {
		dispatchToastMessage({ type: 'error', message: t('Message_deleting_blocked') });
		return;
	}

	const room = message.drid ? await chat.data.getDiscussionByID(message.drid) : undefined;

	await new Promise<void>((resolve, reject) => {
		const mid = chat.currentEditingMessage.getMID();

		const onCloseModal = (): void => {
			setModal(null);

			if (mid === message._id) {
				chat.currentEditingMessage.stop();
			}
			chat.composer?.focus();

			resolve();
		};

		setModal(
			<DeleteMessageConfirmModal room={room} chat={chat} resolve={resolve} reject={reject} message={message} onCancel={onCloseModal} />,
		);
	});
};
