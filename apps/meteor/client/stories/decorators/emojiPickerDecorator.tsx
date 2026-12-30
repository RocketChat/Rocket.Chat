import { EmojiPickerContext } from '@rocket.chat/ui-emoji-picker';
import type { Decorator } from '@storybook/react';
import type { ContextType } from 'react';
import { action } from 'storybook/actions';

const emojiPicker: NonNullable<ContextType<typeof EmojiPickerContext>> = {
	open: action('emojiPicker.open'),
	isOpen: false,
	close: action('emojiPicker.close'),
	emojiToPreview: null,
	handlePreview: () => undefined,
	handleRemovePreview: () => undefined,
	addRecentEmoji: () => undefined,
	emojiListByCategory: [],
	recentEmojis: [],
	setRecentEmojis: () => undefined,
	actualTone: 0,
	currentCategory: 'recent',
	setCurrentCategory: () => undefined,
	customItemsLimit: 90,
	setCustomItemsLimit: () => undefined,
	setActualTone: () => undefined,
	quickReactions: [],
	categoriesIndexes: [],
};

/** Lets components with an emoji button render; opening the picker is logged as an action instead. */
export const emojiPickerDecorator: Decorator = (Story) => (
	<EmojiPickerContext.Provider value={emojiPicker}>
		<Story />
	</EmojiPickerContext.Provider>
);
