import {
	type IMessage,
	type ISubscription,
	type IRoom,
	isOmnichannelRoom,
	isRoomFederated,
	isRoomNativeFederated,
} from '@rocket.chat/core-typings';
import { useRouter, useSetting } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { roomTakesMessageAction } from '../../../../../lib/rooms/roomTakesMessageAction';
import MessageToolbarItem from '../../MessageToolbarItem';

export type ReplyInThreadMessageActionProps = {
	message: IMessage;
	room: IRoom;
	subscription: ISubscription | undefined;
};

const ReplyInThreadMessageAction = ({ message, room, subscription }: ReplyInThreadMessageActionProps) => {
	const router = useRouter();
	const threadsEnabled = useSetting('Threads_enabled', true);
	const { t } = useTranslation();

	if (!threadsEnabled || isOmnichannelRoom(room) || !subscription) {
		return null;
	}
	const isFederated = room && isRoomFederated(room);
	const isFederationBlocked = isFederated && !isRoomNativeFederated(room);

	if (isFederationBlocked) {
		return null;
	}

	const takesThread = roomTakesMessageAction(room, 'thread');

	return (
		<MessageToolbarItem
			id='reply-in-thread'
			icon='thread'
			title={takesThread ? t('Reply_in_thread') : t('XMPP_Threads_Not_Shared')}
			disabled={!takesThread}
			onClick={(event) => {
				event.stopPropagation();
				const routeName = router.getRouteName();

				if (routeName) {
					router.navigate({
						name: routeName,
						params: {
							...router.getRouteParameters(),
							tab: 'thread',
							context: message.tmid || message._id,
						},
					});
				}
			}}
		/>
	);
};

export default ReplyInThreadMessageAction;
