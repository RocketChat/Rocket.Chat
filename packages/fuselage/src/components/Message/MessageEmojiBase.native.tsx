import type { ReactNode } from 'react';
import { Text } from 'react-native';

import { Image, styled } from '../../primitives';

export type MessageEmojiBaseProps = {
	name: string;
	image?: string;
	className?: string;
	children?: ReactNode;
	[key: string]: unknown;
};

const EmojiFrame = styled(Image, { width: 20, height: 20, objectFit: 'contain' });

// The web API passes custom emoji as a CSS `url(...)` string
const extractUrl = (image: string) => {
	const match = image.match(/url\(['"]?([^'"]+?)['"]?\)/);
	return match?.[1];
};

const MessageEmojiBase = ({ name: _name, image, className: _className, children, ...props }: MessageEmojiBaseProps) => {
	const url = image ? extractUrl(image) : undefined;

	if (url) {
		return <EmojiFrame src={url} />;
	}

	return <Text {...props}>{children}</Text>;
};

export default MessageEmojiBase;
