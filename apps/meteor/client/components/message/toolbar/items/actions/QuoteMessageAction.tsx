import {
	type ITranslatedMessage,
	type IMessage,
	type ISubscription,
	isRoomFederated,
	isRoomNativeFederated,
} from '@rocket.chat/core-typings';
import { useTranslation } from 'react-i18next';

import { roomTakesMessageAction } from '../../../../../lib/rooms/roomTakesMessageAction';
import { useChat } from '../../../../../views/room/contexts/ChatContext';
import { useRoom } from '../../../../../views/room/contexts/RoomContext';
import { useMessageListAutoTranslate } from '../../../list/MessageListContext';
import MessageToolbarItem from '../../MessageToolbarItem';

export type QuoteMessageActionProps = {
	message: IMessage & Partial<ITranslatedMessage>;
	subscription: ISubscription | undefined;
};

const QuoteMessageAction = ({ message, subscription }: QuoteMessageActionProps) => {
	const chat = useChat();
	const autoTranslateOptions = useMessageListAutoTranslate();
	const { t } = useTranslation();

	const room = useRoom();

	const isFederated = room && isRoomFederated(room);
	const isFederationBlocked = isFederated && !isRoomNativeFederated(room);

	if (isFederationBlocked) {
		return null;
	}

	if (!chat || !subscription) {
		return null;
	}

	const takesQuote = roomTakesMessageAction(room, 'quote');

	return (
		<MessageToolbarItem
			id='quote-message'
			icon='quote'
			title={takesQuote ? t('Quote') : t('XMPP_Quotes_Not_Shared')}
			disabled={!takesQuote}
			onClick={() => {
				if (message && autoTranslateOptions?.autoTranslateEnabled && autoTranslateOptions.showAutoTranslate(message)) {
					message.msg =
						message.translations && autoTranslateOptions.autoTranslateLanguage
							? message.translations[autoTranslateOptions.autoTranslateLanguage]
							: message.msg;
				}

				chat?.composer?.quoteMessage(message);
			}}
		/>
	);
};

export default QuoteMessageAction;
