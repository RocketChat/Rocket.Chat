import { MessageToolbar } from '@rocket.chat/fuselage';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import type { MessageActionConfig } from '../../../../lib/MessageAction';
import { getMessageContext } from '../../toolbar/MessageToolbar';
import MessageToolbarActionMenu from '../../toolbar/MessageToolbarActionMenu';
import { useForwardMessageAction } from '../../toolbar/useForwardMessageAction';
import { useMessageReaction } from '../../toolbar/useMessageReaction';
import { useQuoteMessageAction } from '../../toolbar/useQuoteMessageAction';
import { useReplyInThreadMessageAction } from '../../toolbar/useReplyInThreadMessageAction';
import type { FileGroupItemToolbarProps } from './FileGroupItemToolbar';
import { useDownloadFileAction } from './hooks/useDownloadFileAction';

/** Every action of a file behind one button, for an image too small for the whole toolbar. */
const FileGroupItemMenu = ({ message, attachment, room, subscription, onChangeMenuVisibility }: FileGroupItemToolbarProps) => {
	const { t } = useTranslation();
	const anchorRef = useRef<HTMLDivElement>(null);
	const reaction = useMessageReaction(message, { room, subscription });
	const quote = useQuoteMessageAction(message, { subscription });
	const replyInThread = useReplyInThreadMessageAction(message, { room, subscription });
	const forward = useForwardMessageAction(message, { room });
	const download = useDownloadFileAction(attachment);

	const react: MessageActionConfig | null = reaction && {
		id: 'reaction-message',
		icon: 'add-reaction',
		label: 'Add_Reaction',
		type: 'communication',
		action: () => anchorRef.current && reaction.openPicker(anchorRef.current),
		order: -4,
		group: 'menu',
	};

	return (
		<MessageToolbar ref={anchorRef} aria-label={t('Message_actions')}>
			<MessageToolbarActionMenu
				message={message}
				context={getMessageContext(message, room)}
				room={room}
				subscription={subscription}
				onChangeMenuVisibility={onChangeMenuVisibility}
				additionalActions={[react, quote, replyInThread, forward, ...download].filter((action) => action !== null)}
			/>
		</MessageToolbar>
	);
};

export default FileGroupItemMenu;
