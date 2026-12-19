import type { ReactNode } from 'react';
import { View } from 'react-native';

export type MessageBlockProps = {
	children?: ReactNode;
	fixedWidth?: boolean;
};

const MessageBlock = ({ children, fixedWidth }: MessageBlockProps) => (
	<View style={{ flexDirection: 'column', ...(fixedWidth ? { maxWidth: 368 } : undefined) }}>{children}</View>
);

export default MessageBlock;
