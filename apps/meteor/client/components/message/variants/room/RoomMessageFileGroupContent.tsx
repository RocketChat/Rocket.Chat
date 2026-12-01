import type { IMessage } from '@rocket.chat/core-typings';
import { isE2EEMessage } from '@rocket.chat/core-typings';
import { useUserId } from '@rocket.chat/ui-contexts';
import { memo } from 'react';

import MessageContentBody from '../../MessageContentBody';
import ReadReceiptIndicator from '../../ReadReceiptIndicator';
import BroadcastMetrics from '../../content/BroadcastMetrics';
import Reactions from '../../content/Reactions';
import FileGroupAttachments from '../../content/fileGroup/FileGroupAttachments';
import { useNormalizedMessage } from '../../hooks/useNormalizedMessage';
import { useMessageListIsBroadcast, useMessageListReadReceipts } from '../../list/MessageListContext';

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

	return (
		<>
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

			{normalizedMessage.reactions && Object.keys(normalizedMessage.reactions).length > 0 && <Reactions message={normalizedMessage} />}

			{broadcast && !!message.u.username && message.u._id !== uid && (
				<BroadcastMetrics username={message.u.username} message={normalizedMessage} />
			)}

			{readReceiptEnabled && <ReadReceiptIndicator mid={lastMessage._id} unread={lastMessage.unread} />}
		</>
	);
};

export default memo(RoomMessageFileGroupContent);
