import {
	isOmnichannelRoom,
	isRoomFederated,
	isRoomNativeFederated,
	type IMessage,
	type IRoom,
	type ISubscription,
} from '@rocket.chat/core-typings';
import { useUser, useEndpoint, usePermission } from '@rocket.chat/ui-contexts';
import { EmojiElement, useEmojiPickerData } from '@rocket.chat/ui-emoji-picker';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { roomCoordinator } from '../../../../../lib/rooms/roomCoordinator';
import { roomTakesMessageAction } from '../../../../../lib/rooms/roomTakesMessageAction';
import { useChat } from '../../../../../views/room/contexts/ChatContext';
import MessageToolbarItem from '../../MessageToolbarItem';

export type ReactionMessageActionProps = {
	message: IMessage;
	room: IRoom;
	subscription: ISubscription | undefined;
	onChangeMenuVisibility?: (visible: boolean) => void;
};

const ReactionMessageAction = ({ message, room, subscription, onChangeMenuVisibility }: ReactionMessageActionProps) => {
	const chat = useChat();
	const user = useUser();
	const setReaction = useEndpoint('POST', '/v1/chat.react');
	const { quickReactions, addRecentEmoji } = useEmojiPickerData();
	const { t } = useTranslation();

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

	if (!roomTakesMessageAction(room, 'reaction')) {
		return (
			<MessageToolbarItem
				id='reaction-message'
				icon='add-reaction'
				title={t('XMPP_Reactions_Not_Shared')}
				disabled
				onClick={() => undefined}
			/>
		);
	}

	const toggleReaction = (emoji: string) => {
		setReaction({
			emoji: `:${emoji}:`,
			messageId: message._id,
		});
		addRecentEmoji(emoji);
	};

	return (
		<>
			{quickReactions.slice(0, 3).map(({ emoji, image }) => {
				return <EmojiElement key={emoji} small title={emoji} emoji={emoji} image={image} onClick={() => toggleReaction(emoji)} />;
			})}
			<MessageToolbarItem
				id='reaction-message'
				icon='add-reaction'
				title={t('Add_Reaction')}
				onClick={(event) => {
					event.stopPropagation();
					chat?.emojiPicker.open(
						event.currentTarget,
						(emoji) => {
							toggleReaction(emoji);
						},
						() => onChangeMenuVisibility?.(false),
					);
					onChangeMenuVisibility?.(true);
				}}
			/>
		</>
	);
};

export default ReactionMessageAction;
