import type { IThreadMainMessage, IThreadMessage } from '@rocket.chat/core-typings';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useUserId, useUserPresence } from '@rocket.chat/ui-contexts';
import { memo } from 'react';

import type { MatrixMessage } from '../../../../lib/e2ee/matrix/MatrixFailures';
import { splitQuoteAttachments } from '../../../../lib/utils/splitQuoteAttachments';
import Attachments from '../../content/Attachments';
import BroadcastMetrics from '../../content/BroadcastMetrics';
import { getMatrixContentKind } from '../../content/getMatrixContentKind';
import Location from '../../content/Location';
import MatrixMediaAttachment from '../../content/MatrixMediaAttachment';
import MatrixQuote from '../../content/MatrixQuote';
import MatrixUnreadableBody from '../../content/MatrixUnreadableBody';
import MessageActions from '../../content/MessageActions';
import MessageText from '../../content/MessageText';
import Reactions from '../../content/Reactions';
import UrlPreviews from '../../content/UrlPreviews';
import { useNormalizedMessage } from '../../hooks/useNormalizedMessage';
import { useMessageListIsBroadcast, useMessageListOembedEnabled, useMessageListReadReceipts } from '../../list/MessageListContext';
import ReadReceiptIndicator from '../../ReadReceiptIndicator';
import UiKitMessageBlock from '../../uikit/UiKitMessageBlock';

export type ThreadMessageContentProps = {
	message: (IThreadMessage | IThreadMainMessage) & Pick<MatrixMessage, 'matrixError' | 'matrixMedia'>;
};

const ThreadMessageContent = ({ message }: ThreadMessageContentProps) => {
	const oembedEnabled = useMessageListOembedEnabled();
	const broadcast = useMessageListIsBroadcast();
	const uid = useUserId();
	const { enabled: readReceiptEnabled } = useMessageListReadReceipts();
	const messageUser = { ...message.u, roles: [], ...useUserPresence(message.u._id) };

	const normalizedMessage = useNormalizedMessage(message);

	const matrixContent = getMatrixContentKind(message);
	if (matrixContent === 'pending') {
		return <MatrixUnreadableBody error={message.matrixError} />;
	}
	if (matrixContent === 'media') {
		return (
			<>
				<MatrixQuote message={message} />
				<MatrixMediaAttachment
					key={`${message.rid}:${message._id}`}
					id={`${message._id}-thread-content`}
					rid={message.rid}
					raw={message.matrixMedia}
					msg={message.msg}
				/>
			</>
		);
	}

	const { quotes, attachments } = splitQuoteAttachments(normalizedMessage.attachments);

	return (
		<>
			<MatrixQuote message={message} />
			<MessageText message={message} normalizedMessage={normalizedMessage} quotes={quotes} />

			{normalizedMessage.blocks && (
				<UiKitMessageBlock
					rid={normalizedMessage.rid}
					mid={normalizedMessage._id}
					blocks={normalizedMessage.blocks}
					mentions={normalizedMessage.mentions}
				/>
			)}

			{!!attachments && (
				<Attachments
					id={message.files?.[0]?._id}
					attachments={attachments}
					source={{ rid: message.rid, mid: message._id, username: message.u.username, name: message.u.name }}
				/>
			)}

			{oembedEnabled && !!normalizedMessage.urls?.length && <UrlPreviews mid={normalizedMessage._id} urls={normalizedMessage.urls} />}

			{normalizedMessage.actionLinks?.length && (
				<MessageActions
					message={normalizedMessage}
					actions={normalizedMessage.actionLinks.map(({ method_id: methodId, i18nLabel, ...action }) => ({
						methodId,
						i18nLabel: i18nLabel as TranslationKey,
						...action,
					}))}
				/>
			)}

			{normalizedMessage.reactions && Object.keys(normalizedMessage.reactions).length && <Reactions message={normalizedMessage} />}

			{normalizedMessage.location && <Location location={normalizedMessage.location} />}

			{broadcast && !!messageUser.username && normalizedMessage.u._id !== uid && (
				<BroadcastMetrics username={messageUser.username} message={normalizedMessage} />
			)}

			{readReceiptEnabled && <ReadReceiptIndicator mid={normalizedMessage._id} unread={normalizedMessage.unread} />}
		</>
	);
};

export default memo(ThreadMessageContent);
