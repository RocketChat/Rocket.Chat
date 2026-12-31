import type { IMessage, ISubscription, IRoom } from '@rocket.chat/core-typings';
import { useTranslation } from 'react-i18next';

import MessageToolbarItem from '../../MessageToolbarItem';
import { useReplyInThreadMessageAction } from '../../useReplyInThreadMessageAction';

export type ReplyInThreadMessageActionProps = {
	message: IMessage;
	room: IRoom;
	subscription: ISubscription | undefined;
};

const ReplyInThreadMessageAction = ({ message, room, subscription }: ReplyInThreadMessageActionProps) => {
	const { t } = useTranslation();
	const replyInThread = useReplyInThreadMessageAction(message, { room, subscription });

	if (!replyInThread) {
		return null;
	}

	return (
		<MessageToolbarItem id={replyInThread.id} icon={replyInThread.icon} title={t(replyInThread.label)} onClick={replyInThread.action} />
	);
};

export default ReplyInThreadMessageAction;
