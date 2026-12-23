import {
	type IMessage,
	type ISubscription,
	type IRoom,
	isOmnichannelRoom,
	isRoomFederated,
	isRoomNativeFederated,
} from '@rocket.chat/core-typings';
import { useRouter, useSetting } from '@rocket.chat/ui-contexts';

import type { MessageActionConfig } from '../../../lib/MessageAction';

export const useReplyInThreadMessageAction = (
	message: IMessage,
	{ room, subscription }: { room: IRoom; subscription: ISubscription | undefined },
): MessageActionConfig | null => {
	const router = useRouter();
	const threadsEnabled = useSetting('Threads_enabled', true);

	if (!threadsEnabled || isOmnichannelRoom(room) || !subscription) {
		return null;
	}
	const isFederated = room && isRoomFederated(room);
	const isFederationBlocked = isFederated && !isRoomNativeFederated(room);

	if (isFederationBlocked) {
		return null;
	}

	return {
		id: 'reply-in-thread',
		icon: 'thread',
		label: 'Reply_in_thread',
		context: ['message', 'message-mobile', 'federated'],
		type: 'communication',
		action(event) {
			event?.stopPropagation();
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
		},
		order: -2,
		group: 'menu',
	};
};
