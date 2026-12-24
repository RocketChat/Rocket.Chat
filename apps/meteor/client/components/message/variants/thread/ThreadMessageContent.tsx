import type { IThreadMainMessage, IThreadMessage } from '@rocket.chat/core-typings';
import { isE2EEMessage } from '@rocket.chat/core-typings';
import { MessageBody } from '@rocket.chat/fuselage';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useUserId, useUserPresence } from '@rocket.chat/ui-contexts';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { matrixReadLabel, type MatrixMessage } from '../../../../lib/e2ee/matrix/MatrixFailures';
import { splitQuoteAttachments } from '../../../../lib/utils/splitQuoteAttachments';
import Attachments from '../../content/Attachments';
import BroadcastMetrics from '../../content/BroadcastMetrics';
import Location from '../../content/Location';
import MatrixQuote from '../../content/MatrixQuote';
import MessageActions from '../../content/MessageActions';
import Reactions from '../../content/Reactions';
import UrlPreviews from '../../content/UrlPreviews';
import { useNormalizedMessage } from '../../hooks/useNormalizedMessage';
import { useMessageListIsBroadcast, useMessageListOembedEnabled, useMessageListReadReceipts } from '../../list/MessageListContext';
import MessageContentBody from '../../MessageContentBody';
import ReadReceiptIndicator from '../../ReadReceiptIndicator';
import UiKitMessageBlock from '../../uikit/UiKitMessageBlock';
import MatrixMediaAttachment from '../room/MatrixMediaAttachment';

export type ThreadMessageContentProps = {
	message: IThreadMessage | IThreadMainMessage;
};

function matrixThreadDisplay(message: MatrixMessage) {
	if (!isE2EEMessage(message) || message.content?.algorithm !== 'm.megolm.v1.aes-sha2') return;
	if (message.e2e !== 'done') return 'pending';
	if (message.matrixMedia !== undefined) return 'media';
}

const ThreadMessageContent = ({ message }: ThreadMessageContentProps) => {
	const encrypted = isE2EEMessage(message);
	const oembedEnabled = useMessageListOembedEnabled();
	const broadcast = useMessageListIsBroadcast();
	const uid = useUserId();
	const { enabled: readReceiptEnabled } = useMessageListReadReceipts();
	const messageUser = { ...message.u, roles: [], ...useUserPresence(message.u._id) };

	const { t } = useTranslation();

	const normalizedMessage = useNormalizedMessage(message);

	const isMessageEncrypted = encrypted && normalizedMessage?.e2e === 'pending';

	const matrix = matrixThreadDisplay(message);
	if (matrix === 'pending') {
		return (
			<MessageBody role='document' aria-roledescription={t('message_body')}>
				{t(matrixReadLabel((message as MatrixMessage).matrixError))}
			</MessageBody>
		);
	}
	if (matrix === 'media') {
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
			{isMessageEncrypted && (
				<MessageBody role='document' aria-roledescription={t('message_body')}>
					{t('E2E_message_encrypted_placeholder')}
				</MessageBody>
			)}

			{encrypted && <MatrixQuote message={message} />}

			{!!quotes?.length && (
				<Attachments
					attachments={quotes}
					source={{ rid: message.rid, mid: message._id, username: message.u.username, name: message.u.name }}
				/>
			)}

			{!normalizedMessage.blocks?.length && !!normalizedMessage.md?.length && (
				<>
					{(!encrypted || normalizedMessage.e2e === 'done') && (
						<MessageContentBody
							md={normalizedMessage.md}
							msg={normalizedMessage.mdSource}
							mentions={normalizedMessage.mentions}
							channels={normalizedMessage.channels}
						/>
					)}
				</>
			)}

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

			{oembedEnabled && !!normalizedMessage.urls?.length && <UrlPreviews urls={normalizedMessage.urls} />}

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
