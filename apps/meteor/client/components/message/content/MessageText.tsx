import type { IMessage } from '@rocket.chat/core-typings';
import { isE2EEMessage } from '@rocket.chat/core-typings';
import { MessageBody } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import type { MessageWithMdEnforced } from '../../../lib/parseMessageTextToAstMarkdown';
import MessageContentBody from '../MessageContentBody';
import Attachments from './Attachments';

export type MessageTextProps = {
	message: IMessage;
	normalizedMessage: MessageWithMdEnforced;
	quotes: NonNullable<IMessage['attachments']>;
	id?: string;
	searchText?: string;
};

const MessageText = ({ message, normalizedMessage, quotes, id, searchText }: MessageTextProps) => {
	const { t } = useTranslation();
	const encrypted = isE2EEMessage(message);
	const unreadable = normalizedMessage.unreadable ?? (normalizedMessage.e2e === 'pending' && 'E2E_message_encrypted_placeholder');

	return (
		<>
			{encrypted && unreadable && (
				<MessageBody role='document' aria-roledescription={t('message_body')}>
					{t(unreadable)}
				</MessageBody>
			)}

			{!!quotes.length && (
				<Attachments
					attachments={quotes}
					source={{ rid: message.rid, mid: message._id, username: message.u.username, name: message.u.name }}
				/>
			)}

			{!normalizedMessage.blocks?.length && !!normalizedMessage.md?.length && (!encrypted || normalizedMessage.e2e === 'done') && (
				<MessageContentBody
					id={id}
					md={normalizedMessage.md}
					msg={normalizedMessage.mdSource}
					mentions={normalizedMessage.mentions}
					channels={normalizedMessage.channels}
					searchText={searchText}
				/>
			)}
		</>
	);
};

export default MessageText;
