import type { IMessage, MessageQuoteAttachment } from '@rocket.chat/core-typings';
import { IconButton } from '@rocket.chat/fuselage';
import { useUserDisplayName } from '@rocket.chat/ui-client';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import { QuoteAttachment } from '../../../../components/message/content/attachments/QuoteAttachment';
import AttachmentProvider from '../../../../providers/AttachmentProvider';
import { useChat } from '../../contexts/ChatContext';
import QuotedMessageItem from '../layout/QuotedMessageItem';

export type MessageBoxReplyProps = { reply: IMessage };

const MessageBoxReply = ({ reply }: MessageBoxReplyProps) => {
	const { t } = useTranslation();
	const chat = useChat();

	const displayName = useUserDisplayName(reply?.u);

	return (
		<QuotedMessageItem
			dismiss={
				<IconButton
					size='mini'
					icon='cross'
					aria-label={t('Dismiss_quoted_message')}
					onClick={() => chat?.composer?.dismissQuotedMessage(reply._id)}
				/>
			}
		>
			<AttachmentProvider>
				<QuoteAttachment
					attachment={
						{
							text: reply.msg,
							md: reply.md,
							author_name: reply.alias || displayName,
							author_icon: `/avatar/${reply.u.username}`,
							ts: reply.ts,
							attachments: reply?.attachments?.map((obj) => ({ ...obj, collapsed: true })),
							collapsed: true,
						} as MessageQuoteAttachment
					}
				/>
			</AttachmentProvider>
		</QuotedMessageItem>
	);
};

export default memo(MessageBoxReply);
