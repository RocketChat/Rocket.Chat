import type { IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';
import { EmojiElement, useEmojiPickerData } from '@rocket.chat/ui-emoji-picker';
import { useTranslation } from 'react-i18next';

import MessageToolbarItem from '../../MessageToolbarItem';
import { useMessageReaction } from '../../useMessageReaction';

export type ReactionMessageActionProps = {
	message: IMessage;
	room: IRoom;
	subscription: ISubscription | undefined;
	onChangeMenuVisibility?: (visible: boolean) => void;
};

const ReactionMessageAction = ({ message, room, subscription, onChangeMenuVisibility }: ReactionMessageActionProps) => {
	const { quickReactions } = useEmojiPickerData();
	const { t } = useTranslation();
	const reaction = useMessageReaction(message, { room, subscription });

	if (!reaction) {
		return null;
	}

	return (
		<>
			{quickReactions.slice(0, 3).map(({ emoji, image }) => {
				return <EmojiElement key={emoji} small title={emoji} emoji={emoji} image={image} onClick={() => reaction.toggleReaction(emoji)} />;
			})}
			<MessageToolbarItem
				id='reaction-message'
				icon='add-reaction'
				title={t('Add_Reaction')}
				onClick={(event) => {
					event.stopPropagation();
					reaction.openPicker(event.currentTarget, () => onChangeMenuVisibility?.(false));
					onChangeMenuVisibility?.(true);
				}}
			/>
		</>
	);
};

export default ReactionMessageAction;
