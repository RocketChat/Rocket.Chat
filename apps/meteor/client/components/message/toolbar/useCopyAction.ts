import type { IMessage, ISubscription } from '@rocket.chat/core-typings';

import { useCopyWithToast } from '../../../hooks/useCopyWithToast';
import type { MessageActionConfig } from '../../../lib/MessageAction';

const getMainMessageText = (message: IMessage): IMessage => {
	const newMessage = { ...message };
	newMessage.msg = newMessage.msg || newMessage.attachments?.[0]?.description || newMessage.attachments?.[0]?.title || '';
	newMessage.md = newMessage.md || newMessage.attachments?.[0]?.descriptionMd || undefined;
	return { ...newMessage };
};

export const useCopyAction = (
	message: IMessage,
	{ subscription }: { subscription: ISubscription | undefined },
): MessageActionConfig | null => {
	const copy = useCopyWithToast();

	if (!subscription) {
		return null;
	}

	return {
		id: 'copy',
		icon: 'copy',
		label: 'Copy_text',
		context: ['message', 'message-mobile', 'threads', 'federated'],
		type: 'duplication',
		async action() {
			await copy(getMainMessageText(message).msg);
		},
		order: 6,
		group: 'menu',
	};
};
