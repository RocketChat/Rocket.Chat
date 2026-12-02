import type { FileAttachmentProps, IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';
import { MessageToolbar } from '@rocket.chat/fuselage';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useDownloadAttachments } from './hooks/useDownloadAttachments';
import type { MessageActionConfig } from '../../../../lib/MessageAction';
import MessageToolbarActionMenu from '../../toolbar/MessageToolbarActionMenu';

export type FileGroupItemToolbarProps = {
	message: IMessage;
	attachment: FileAttachmentProps;
	room: IRoom;
	subscription: ISubscription | undefined;
	onChangeMenuVisibility: (visible: boolean) => void;
};

const FileGroupItemToolbar = ({ message, attachment, room, subscription, onChangeMenuVisibility }: FileGroupItemToolbarProps) => {
	const { t } = useTranslation();
	const downloadAttachments = useDownloadAttachments();

	const additionalActions = useMemo<MessageActionConfig[]>(
		() =>
			attachment.title_link_download
				? [
						{
							id: 'download-file',
							icon: 'cloud-arrow-down',
							label: 'Download',
							type: 'duplication',
							order: 0,
							group: 'menu',
							action: () => downloadAttachments([attachment]),
						},
					]
				: [],
		[attachment, downloadAttachments],
	);

	return (
		<MessageToolbar aria-label={t('Message_actions')}>
			<MessageToolbarActionMenu
				message={message}
				context='message'
				room={room}
				subscription={subscription}
				onChangeMenuVisibility={onChangeMenuVisibility}
				additionalActions={additionalActions}
			/>
		</MessageToolbar>
	);
};

export default FileGroupItemToolbar;
