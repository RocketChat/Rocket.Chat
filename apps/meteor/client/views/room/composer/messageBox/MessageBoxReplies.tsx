import { memo, useSyncExternalStore } from 'react';

import { useChat } from '../../contexts/ChatContext';
import QuotedMessageList from '../layout/QuotedMessageList';
import MessageBoxReply from './MessageBoxReply';

const MessageBoxReplies = () => {
	const chat = useChat();

	if (!chat?.composer?.quotedMessages) {
		throw new Error('Chat context not found');
	}

	const replies = useSyncExternalStore(chat.composer.quotedMessages.subscribe, chat.composer.quotedMessages.get);

	if (!replies.length) {
		return null;
	}

	return (
		<QuotedMessageList>
			{replies.map((reply) => (
				<MessageBoxReply key={reply._id} reply={reply} />
			))}
		</QuotedMessageList>
	);
};

export default memo(MessageBoxReplies);
