import type { FileAttachmentProps, IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';

import MessageToolbar from '../../toolbar/MessageToolbar';
import { useDownloadFileAction } from './hooks/useDownloadFileAction';

export type FileGroupItemToolbarProps = {
	message: IMessage;
	attachment: FileAttachmentProps;
	room: IRoom;
	subscription: ISubscription | undefined;
	onChangeMenuVisibility: (visible: boolean) => void;
};

const FileGroupItemToolbar = ({ message, attachment, room, subscription, onChangeMenuVisibility }: FileGroupItemToolbarProps) => {
	const additionalActions = useDownloadFileAction(attachment);

	return (
		<MessageToolbar
			message={message}
			room={room}
			subscription={subscription}
			onChangeMenuVisibility={onChangeMenuVisibility}
			additionalActions={additionalActions}
		/>
	);
};

export default FileGroupItemToolbar;
