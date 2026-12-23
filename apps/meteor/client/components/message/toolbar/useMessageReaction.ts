import {
	isOmnichannelRoom,
	isRoomFederated,
	isRoomNativeFederated,
	type IMessage,
	type IRoom,
	type ISubscription,
} from '@rocket.chat/core-typings';
import { useUser, useEndpoint, usePermission } from '@rocket.chat/ui-contexts';
import { useEmojiPickerData } from '@rocket.chat/ui-emoji-picker';
import { useMemo } from 'react';

import { roomCoordinator } from '../../../lib/rooms/roomCoordinator';
import { useChat } from '../../../views/room/contexts/ChatContext';

/** Reacting to a message, or `null` when the user may not. */
export const useMessageReaction = (
	message: IMessage,
	{ room, subscription }: { room: IRoom; subscription: ISubscription | undefined },
): { toggleReaction: (emoji: string) => void; openPicker: (anchor: Element, onClose?: () => void) => void } | null => {
	const chat = useChat();
	const user = useUser();
	const setReaction = useEndpoint('POST', '/v1/chat.react');
	const { addRecentEmoji } = useEmojiPickerData();

	const isFederated = room && isRoomFederated(room);
	const isFederationBlocked = isFederated && !isRoomNativeFederated(room);

	// depend on post-readonly so readOnly re-evaluates when the permission toggles at runtime.
	const postReadOnly = usePermission('post-readonly', room._id);
	const enabled = useMemo(
		() => {
			if (isFederationBlocked) {
				return false;
			}

			if (!chat || isOmnichannelRoom(room) || !subscription || message.private || !user) {
				return false;
			}

			if (roomCoordinator.readOnly(room, user) && !room.reactWhenReadOnly) {
				return false;
			}

			return true;
		},
		// oxlint-disable-next-line react-hooks/exhaustive-deps
		[chat, room, subscription, message.private, user, isFederationBlocked, postReadOnly],
	);

	if (!enabled) {
		return null;
	}

	const toggleReaction = (emoji: string) => {
		setReaction({
			emoji: `:${emoji}:`,
			messageId: message._id,
		});
		addRecentEmoji(emoji);
	};

	return {
		toggleReaction,
		openPicker: (anchor, onClose) => chat?.emojiPicker.open(anchor, toggleReaction, onClose),
	};
};
