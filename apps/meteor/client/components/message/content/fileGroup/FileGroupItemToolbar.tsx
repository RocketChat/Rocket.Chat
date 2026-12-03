import type { FileAttachmentProps, IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';
import { useMemo } from 'react';

import { useDownloadAttachments } from './hooks/useDownloadAttachments';
import type { MessageActionConfig } from '../../../../lib/MessageAction';
import MessageToolbar from '../../toolbar/MessageToolbar';

export type FileGroupItemToolbarProps = {
	message: IMessage;
	attachment: FileAttachmentProps;
	room: IRoom;
	subscription: ISubscription | undefined;
	onChangeMenuVisibility: (visible: boolean) => void;
};

const FileGroupItemToolbar = ({ message, attachment, room, subscription, onChangeMenuVisibility }: FileGroupItemToolbarProps) => {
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
		<MessageToolbar
			message={message}
			messageContext='message'
			room={room}
			subscription={subscription}
			onChangeMenuVisibility={onChangeMenuVisibility}
			additionalActions={additionalActions}
		/>
	);
};

export default FileGroupItemToolbar;
