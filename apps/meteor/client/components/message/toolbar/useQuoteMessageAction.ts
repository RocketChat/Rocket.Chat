import {
	type ITranslatedMessage,
	type IMessage,
	type ISubscription,
	isRoomFederated,
	isRoomNativeFederated,
} from '@rocket.chat/core-typings';

import type { MessageActionConfig } from '../../../lib/MessageAction';
import { useChat } from '../../../views/room/contexts/ChatContext';
import { useRoom } from '../../../views/room/contexts/RoomContext';
import { useMessageListAutoTranslate } from '../list/MessageListContext';

export const useQuoteMessageAction = (
	message: IMessage & Partial<ITranslatedMessage>,
	{ subscription }: { subscription: ISubscription | undefined },
): MessageActionConfig | null => {
	const chat = useChat();
	const autoTranslateOptions = useMessageListAutoTranslate();

	const room = useRoom();

	const isFederated = room && isRoomFederated(room);
	const isFederationBlocked = isFederated && !isRoomNativeFederated(room);

	if (isFederationBlocked) {
		return null;
	}

	if (!chat || !subscription) {
		return null;
	}

	return {
		id: 'quote-message',
		icon: 'quote',
		label: 'Quote',
		context: ['message', 'message-mobile', 'threads', 'federated'],
		type: 'communication',
		action() {
			if (message && autoTranslateOptions?.autoTranslateEnabled && autoTranslateOptions.showAutoTranslate(message)) {
				message.msg =
					message.translations && autoTranslateOptions.autoTranslateLanguage
						? message.translations[autoTranslateOptions.autoTranslateLanguage]
						: message.msg;
			}

			chat?.composer?.quoteMessage(message);
		},
		order: -3,
		group: 'menu',
	};
};
