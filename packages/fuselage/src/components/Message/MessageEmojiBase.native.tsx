import type { ReactNode } from 'react';
import { Image, Text } from 'react-native';

export type MessageEmojiBaseProps = {
	name: string;
	image?: string;
	className?: string;
	children?: ReactNode;
	[key: string]: unknown;
};

// The web API passes custom emoji as a CSS `url(...)` string
const extractUrl = (image: string) => {
	const match = image.match(/url\(['"]?([^'"]+?)['"]?\)/);
	return match?.[1];
};

const MessageEmojiBase = ({ name: _name, image, className: _className, children, ...props }: MessageEmojiBaseProps) => {
	const url = image ? extractUrl(image) : undefined;

	if (url) {
		return <Image source={{ uri: url }} style={{ width: 20, height: 20 }} resizeMode='contain' />;
	}

	return <Text {...props}>{children}</Text>;
};

export default MessageEmojiBase;
