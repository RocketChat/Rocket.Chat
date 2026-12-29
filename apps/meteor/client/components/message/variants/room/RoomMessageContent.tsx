import { isDiscussionMessage, isThreadMainMessage } from '@rocket.chat/core-typings';
import { useUserId, useUserPresence } from '@rocket.chat/ui-contexts';
import { memo } from 'react';

import type { MatrixMessage } from '../../../../lib/e2ee/matrix/MatrixFailures';
import { useChat } from '../../../../views/room/contexts/ChatContext';
import BroadcastMetrics from '../../content/BroadcastMetrics';
import DiscussionMetrics from '../../content/DiscussionMetrics';
import { getMatrixContentKind } from '../../content/getMatrixContentKind';
import Location from '../../content/Location';
import MatrixMediaAttachment from '../../content/MatrixMediaAttachment';
import MatrixQuote from '../../content/MatrixQuote';
import MatrixUnreadableBody from '../../content/MatrixUnreadableBody';
import Reactions from '../../content/Reactions';
import ThreadMetrics from '../../content/ThreadMetrics';
import { useNormalizedMessage } from '../../hooks/useNormalizedMessage';
import { useMessageListIsBroadcast, useMessageListReadReceipts } from '../../list/MessageListContext';
import ReadReceiptIndicator from '../../ReadReceiptIndicator';
import RoomMessageBody from './RoomMessageBody';

export type RoomMessageContentProps = {
	message: MatrixMessage;
	unread: boolean;
	mention: boolean;
	all: boolean;
	searchText?: string;
};

const RoomMessageContent = ({ message, unread, all, mention, searchText }: RoomMessageContentProps) => {
	const broadcast = useMessageListIsBroadcast();
	const uid = useUserId();
	const { enabled: readReceiptEnabled } = useMessageListReadReceipts();
	const messageUser = { ...message.u, roles: [], ...useUserPresence(message.u._id) };
	const chat = useChat();

	const normalizedMessage = useNormalizedMessage(message);
	const matrixContent = getMatrixContentKind(message);

	if (matrixContent === 'pending') {
		return <MatrixUnreadableBody error={message.matrixError} />;
	}

	return (
		<>
			<MatrixQuote message={message} />

			{matrixContent === 'media' ? (
				<MatrixMediaAttachment
					key={`${message.rid}:${message._id}`}
					id={`${message._id}-content`}
					rid={message.rid}
					raw={message.matrixMedia}
					msg={message.msg}
				/>
			) : (
				<RoomMessageBody message={message} normalizedMessage={normalizedMessage} searchText={searchText} />
			)}

			{normalizedMessage.reactions && Object.keys(normalizedMessage.reactions).length && <Reactions message={normalizedMessage} />}

			{chat && isThreadMainMessage(normalizedMessage) && (
				<ThreadMetrics
					counter={normalizedMessage.tcount}
					following={Boolean(uid && normalizedMessage.replies?.includes(uid))}
					mid={normalizedMessage._id}
					rid={normalizedMessage.rid}
					lm={normalizedMessage.tlm}
					unread={unread}
					mention={mention}
					all={all}
					participants={normalizedMessage.replies}
				/>
			)}

			{isDiscussionMessage(normalizedMessage) && (
				<DiscussionMetrics
					count={normalizedMessage.dcount}
					drid={normalizedMessage.drid}
					lm={normalizedMessage.dlm}
					rid={normalizedMessage.rid}
				/>
			)}

			{matrixContent !== 'media' && normalizedMessage.location && <Location location={normalizedMessage.location} />}

			{broadcast && !!messageUser.username && normalizedMessage.u._id !== uid && (
				<BroadcastMetrics username={messageUser.username} message={normalizedMessage} />
			)}

			{readReceiptEnabled && <ReadReceiptIndicator mid={normalizedMessage._id} unread={normalizedMessage.unread} />}
		</>
	);
};

export default memo(RoomMessageContent);
