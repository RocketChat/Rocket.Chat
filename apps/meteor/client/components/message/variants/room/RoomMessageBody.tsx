import type { IMessage } from '@rocket.chat/core-typings';
import type { TranslationKey } from '@rocket.chat/ui-contexts';

import type { MessageWithMdEnforced } from '../../../../lib/parseMessageTextToAstMarkdown';
import { splitQuoteAttachments } from '../../../../lib/utils/splitQuoteAttachments';
import Attachments from '../../content/Attachments';
import MessageActions from '../../content/MessageActions';
import MessageText from '../../content/MessageText';
import UrlPreviews from '../../content/UrlPreviews';
import { useMessageListOembedEnabled } from '../../list/MessageListContext';
import UiKitMessageBlock from '../../uikit/UiKitMessageBlock';

export type RoomMessageBodyProps = {
	message: IMessage;
	normalizedMessage: MessageWithMdEnforced;
	searchText?: string;
};

const RoomMessageBody = ({ message, normalizedMessage, searchText }: RoomMessageBodyProps) => {
	const oembedEnabled = useMessageListOembedEnabled();
	const { quotes, attachments } = splitQuoteAttachments(normalizedMessage.attachments);

	return (
		<>
			<MessageText
				message={message}
				normalizedMessage={normalizedMessage}
				quotes={quotes}
				id={`${normalizedMessage._id}-content`}
				searchText={searchText}
			/>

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
		</>
	);
};

export default RoomMessageBody;
