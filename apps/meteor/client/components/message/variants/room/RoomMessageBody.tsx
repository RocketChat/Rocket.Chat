import type { IMessage } from '@rocket.chat/core-typings';
import type { TranslationKey } from '@rocket.chat/ui-contexts';

import type { MessageWithMdEnforced } from '../../../../lib/parseMessageTextToAstMarkdown';
import { splitQuoteAttachments } from '../../../../lib/utils/splitQuoteAttachments';
import Attachments from '../../content/Attachments';
import MessageActions from '../../content/MessageActions';
import UrlPreviews from '../../content/UrlPreviews';
import { useMessageListOembedEnabled } from '../../list/MessageListContext';
import MessageContentBody from '../../MessageContentBody';
import UiKitMessageBlock from '../../uikit/UiKitMessageBlock';

export type RoomMessageBodyProps = {
	message: IMessage;
	normalizedMessage: MessageWithMdEnforced;
	encrypted: boolean;
	searchText?: string;
};

const RoomMessageBody = ({ message, normalizedMessage, encrypted, searchText }: RoomMessageBodyProps) => {
	const oembedEnabled = useMessageListOembedEnabled();
	const { quotes, attachments } = splitQuoteAttachments(normalizedMessage.attachments);

	return (
		<>
			{!!quotes.length && (
				<Attachments
					attachments={quotes}
					source={{ rid: message.rid, mid: message._id, username: message.u.username, name: message.u.name }}
				/>
			)}

			{!normalizedMessage.blocks?.length && !!normalizedMessage.md?.length && (!encrypted || normalizedMessage.e2e === 'done') && (
				<MessageContentBody
					id={`${normalizedMessage._id}-content`}
					md={normalizedMessage.md}
					msg={normalizedMessage.mdSource}
					mentions={normalizedMessage.mentions}
					channels={normalizedMessage.channels}
					searchText={searchText}
				/>
			)}

			{!!attachments && (
				<Attachments
					id={message.files?.[0]?._id}
					attachments={attachments}
					source={{ rid: message.rid, mid: message._id, username: message.u.username, name: message.u.name }}
				/>
			)}

			{normalizedMessage.blocks && (
				<UiKitMessageBlock
					rid={normalizedMessage.rid}
					mid={normalizedMessage._id}
					blocks={normalizedMessage.blocks}
					mentions={normalizedMessage.mentions}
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
		</>
	);
};

export default RoomMessageBody;
