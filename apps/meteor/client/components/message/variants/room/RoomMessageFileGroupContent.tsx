import type { IMessage } from '@rocket.chat/core-typings';
import { isE2EEMessage } from '@rocket.chat/core-typings';
import { useUserId } from '@rocket.chat/ui-contexts';
import { memo, useContext, useMemo } from 'react';

import MessageContentBody from '../../MessageContentBody';
import ReadReceiptIndicator from '../../ReadReceiptIndicator';
import BroadcastMetrics from '../../content/BroadcastMetrics';
import Reactions from '../../content/Reactions';
import FileGroupAttachments from '../../content/fileGroup/FileGroupAttachments';
import { mergeFileGroupReactions } from '../../content/fileGroup/mergeFileGroupReactions';
import { useToggleReactionMutation } from '../../content/reactions/useToggleReactionMutation';
import { useNormalizedMessage } from '../../hooks/useNormalizedMessage';
import { MessageGroupContext } from '../../list/MessageGroupContext';
import { MessageListContext, useMessageListIsBroadcast, useMessageListReadReceipts } from '../../list/MessageListContext';

type RoomMessageFileGroupContentProps = {
	messages: IMessage[];
};

const RoomMessageFileGroupContent = ({ messages }: RoomMessageFileGroupContentProps) => {
	const [message] = messages;
	const lastMessage = messages[messages.length - 1];
	const uid = useUserId();
	const broadcast = useMessageListIsBroadcast();
	const { enabled: readReceiptEnabled } = useMessageListReadReceipts();
	const normalizedMessage = useNormalizedMessage(message);
	const encrypted = isE2EEMessage(message);
	const { username } = useContext(MessageListContext);
	const toggleReactionMutation = useToggleReactionMutation();
	const reactions = useMemo(() => mergeFileGroupReactions(messages), [messages]);

	const toggleReaction = (reaction: string) => {
		const reacted = messages.filter(({ reactions }) => !!username && reactions?.[reaction]?.usernames.includes(username));
		(reacted.length ? reacted : [message]).forEach(({ _id }) => toggleReactionMutation.mutate({ mid: _id, reaction }));
	};

	return (
		<MessageGroupContext.Provider value={message}>
			{!!normalizedMessage.md?.length && (!encrypted || normalizedMessage.e2e === 'done') && (
				<MessageContentBody
					id={`${normalizedMessage._id}-content`}
					md={normalizedMessage.md}
					msg={normalizedMessage.mdSource}
					mentions={normalizedMessage.mentions}
					channels={normalizedMessage.channels}
				/>
			)}

			<FileGroupAttachments messages={messages} />

			{Object.keys(reactions).length > 0 && <Reactions message={{ ...normalizedMessage, reactions }} onToggleReaction={toggleReaction} />}

			{broadcast && !!message.u.username && message.u._id !== uid && (
				<BroadcastMetrics username={message.u.username} message={normalizedMessage} />
			)}

			{readReceiptEnabled && <ReadReceiptIndicator mid={lastMessage._id} unread={lastMessage.unread} />}
		</MessageGroupContext.Provider>
	);
};

export default memo(RoomMessageFileGroupContent);
