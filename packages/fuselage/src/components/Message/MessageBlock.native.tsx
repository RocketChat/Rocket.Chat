import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { MessageBlockContract } from './Message.contract';

export type MessageBlockProps = Pick<MessageBlockContract, 'children' | 'fixedWidth'>;

function MessageBlock({ children, fixedWidth }: MessageBlockProps) {
	return <View style={{ flexDirection: 'column', maxWidth: fixedWidth ? 368 : undefined }}>{children}</View>;
}

export default MessageBlock;
