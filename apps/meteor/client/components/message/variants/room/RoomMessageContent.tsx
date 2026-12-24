import { isDiscussionMessage, isThreadMainMessage, isE2EEMessage } from '@rocket.chat/core-typings';
import { MessageBody } from '@rocket.chat/fuselage';
import { useUserId, useUserPresence } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { matrixReadLabel, type MatrixMessage } from '../../../../lib/e2ee/matrix/MatrixFailures';
import { useChat } from '../../../../views/room/contexts/ChatContext';
import BroadcastMetrics from '../../content/BroadcastMetrics';
import DiscussionMetrics from '../../content/DiscussionMetrics';
import Location from '../../content/Location';
import MatrixQuote from '../../content/MatrixQuote';
import Reactions from '../../content/Reactions';
import ThreadMetrics from '../../content/ThreadMetrics';
import { useNormalizedMessage } from '../../hooks/useNormalizedMessage';
import { useMessageListIsBroadcast, useMessageListReadReceipts } from '../../list/MessageListContext';
import ReadReceiptIndicator from '../../ReadReceiptIndicator';
import MatrixMediaAttachment from './MatrixMediaAttachment';
import RoomMessageBody from './RoomMessageBody';

export type RoomMessageContentProps = {
	message: MatrixMessage;
	unread: boolean;
	mention: boolean;
	all: boolean;
	searchText?: string;
};

const RoomMessageContent = ({ message, unread, all, mention, searchText }: RoomMessageContentProps) => {
	const { matrixError } = message;
	const encrypted = isE2EEMessage(message);
	const broadcast = useMessageListIsBroadcast();
	const uid = useUserId();
	const { enabled: readReceiptEnabled } = useMessageListReadReceipts();
	const messageUser = { ...message.u, roles: [], ...useUserPresence(message.u._id) };
	const chat = useChat();
	const { t } = useTranslation();

	const normalizedMessage = useNormalizedMessage(message);
	const isMessageEncrypted = encrypted && normalizedMessage.e2e === 'pending';
	const megolm = encrypted && message.content?.algorithm === 'm.megolm.v1.aes-sha2';
	const hasMatrixMedia = megolm && message.matrixMedia !== undefined;

	if (megolm && isMessageEncrypted) {
		return (
			<MessageBody role='document' aria-roledescription={t('message_body')}>
				{t(matrixReadLabel(matrixError))}
			</MessageBody>
		);
	}

	return (
		<>
			{isMessageEncrypted && (
				<MessageBody role='document' aria-roledescription={t('message_body')}>
					{t('E2E_message_encrypted_placeholder')}
				</MessageBody>
			)}

			{megolm && <MatrixQuote message={message} />}

			{hasMatrixMedia && message.e2e === 'done' && (
				<MatrixMediaAttachment
					key={`${message.rid}:${message._id}`}
					id={`${message._id}-content`}
					rid={message.rid}
					raw={message.matrixMedia}
					msg={message.msg}
				/>
			)}

			{!hasMatrixMedia && (
				<RoomMessageBody message={message} normalizedMessage={normalizedMessage} encrypted={encrypted} searchText={searchText} />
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

			{!hasMatrixMedia && normalizedMessage.location && <Location location={normalizedMessage.location} />}

			{broadcast && !!messageUser.username && normalizedMessage.u._id !== uid && (
				<BroadcastMetrics username={messageUser.username} message={normalizedMessage} />
			)}

			{readReceiptEnabled && <ReadReceiptIndicator mid={normalizedMessage._id} unread={normalizedMessage.unread} />}
		</>
	);
};

export default memo(RoomMessageContent);
