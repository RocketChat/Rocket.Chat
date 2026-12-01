import { useToolbar } from '@react-aria/toolbar';
import type { FileAttachmentProps, IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';
import { MessageToolbar } from '@rocket.chat/fuselage';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useDownloadAttachments } from './hooks/useDownloadAttachments';
import MessageToolbarActionMenu from '../../toolbar/MessageToolbarActionMenu';
import MessageToolbarItem from '../../toolbar/MessageToolbarItem';
import QuoteMessageAction from '../../toolbar/items/actions/QuoteMessageAction';
import ReplyInThreadMessageAction from '../../toolbar/items/actions/ReplyInThreadMessageAction';

export type FileGroupItemToolbarProps = {
	message: IMessage;
	attachment: FileAttachmentProps;
	room: IRoom;
	subscription: ISubscription | undefined;
	onChangeMenuVisibility: (visible: boolean) => void;
};

const FileGroupItemToolbar = ({ message, attachment, room, subscription, onChangeMenuVisibility }: FileGroupItemToolbarProps) => {
	const { t } = useTranslation();
	const toolbarRef = useRef(null);
	const { toolbarProps } = useToolbar({}, toolbarRef);
	const downloadAttachments = useDownloadAttachments();

	return (
		<MessageToolbar ref={toolbarRef} {...toolbarProps} aria-label={t('Message_actions')}>
			{attachment.title_link_download && (
				<MessageToolbarItem
					id='download-file'
					icon='cloud-arrow-down'
					title={t('Download')}
					onClick={(event) => {
						event.stopPropagation();
						downloadAttachments([attachment]);
					}}
				/>
			)}
			<QuoteMessageAction message={message} subscription={subscription} />
			<ReplyInThreadMessageAction message={message} room={room} subscription={subscription} />
			<MessageToolbarActionMenu
				message={message}
				context='message'
				room={room}
				subscription={subscription}
				onChangeMenuVisibility={onChangeMenuVisibility}
			/>
		</MessageToolbar>
	);
};

export default FileGroupItemToolbar;
