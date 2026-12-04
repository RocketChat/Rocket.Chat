import { MessageBody, Skeleton } from '@rocket.chat/fuselage';
import { Markup } from '@rocket.chat/gazzodown';
import type { ComponentProps, ReactNode } from 'react';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';

import type { MessageWithMdEnforced } from '../../lib/parseMessageTextToAstMarkdown';
import GazzodownText from '../GazzodownText';

export type MessageContentBodyProps = Pick<MessageWithMdEnforced, 'mentions' | 'channels' | 'md'> & {
	/** Original source text the `md` was parsed from; used to render the fallback of unsupported blocks. */
	msg?: string;
	searchText?: string;
	/** Shown at the start of the first line, before the text, such as the message's security label */
	lead?: ReactNode;
} & ComponentProps<typeof MessageBody>;

const MessageContentBody = ({ mentions, channels, md, msg, searchText, lead, ...props }: MessageContentBodyProps) => {
	const { t } = useTranslation();

	return (
		<MessageBody role='document' aria-roledescription={t('message_body')} dir='auto' {...props}>
			{lead}
			<Suspense fallback={<Skeleton />}>
				<GazzodownText channels={channels} mentions={mentions} searchText={searchText}>
					<Markup tokens={md} source={msg} />
				</GazzodownText>
			</Suspense>
		</MessageBody>
	);
};

export default MessageContentBody;
