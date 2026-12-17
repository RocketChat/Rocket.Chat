import type * as MessageParser from '@rocket.chat/message-parser';
import { useContext, memo } from 'react';

import PlainSpan from '../elements/PlainSpan.js';
import { MarkupInteractionContext } from '../MarkupInteractionContext.js';
import EmojiRenderer from './EmojiRenderer.js';

export type EmojiProps = MessageParser.Emoji & {
	big?: boolean;
	preview?: boolean;
};

const Emoji = ({ big = false, preview = false, ...emoji }: EmojiProps) => {
	const { convertAsciiToEmoji, useEmoji } = useContext(MarkupInteractionContext);

	const asciiEmoji = 'shortCode' in emoji && emoji.value.value !== emoji.shortCode ? emoji.value.value : undefined;

	if (!useEmoji && 'shortCode' in emoji) {
		return <PlainSpan text={emoji.shortCode === emoji.value.value ? `:${emoji.shortCode}:` : emoji.value.value} />;
	}

	if (!convertAsciiToEmoji && asciiEmoji) {
		return <PlainSpan text={asciiEmoji} />;
	}

	return <EmojiRenderer big={big} preview={preview} {...emoji} />;
};

export default memo(Emoji);
