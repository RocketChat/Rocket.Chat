import type { IRoom, IMessage } from '@rocket.chat/core-typings';
import { useTranslation } from 'react-i18next';

import MessageToolbarItem from '../../MessageToolbarItem';
import { useForwardMessageAction } from '../../useForwardMessageAction';

export type ForwardMessageActionProps = {
	message: IMessage;
	room: IRoom;
};

const ForwardMessageAction = ({ message, room }: ForwardMessageActionProps) => {
	const { t } = useTranslation();
	const forward = useForwardMessageAction(message, { room });

	return (
		<MessageToolbarItem
			id={forward.id}
			icon={forward.icon}
			title={forward.tooltip ?? t(forward.label)}
			disabled={forward.disabled}
			onClick={forward.action}
		/>
	);
};

export default ForwardMessageAction;
