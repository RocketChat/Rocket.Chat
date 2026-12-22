import type { ReactNode } from 'react';
import { View } from 'react-native';

import { MessageHeaderContext } from './MessageContext';

export type MessageHeaderProps = {
	children?: ReactNode;
};

const MessageHeader = ({ children }: MessageHeaderProps) => (
	<MessageHeaderContext.Provider value>
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{children}</View>
	</MessageHeaderContext.Provider>
);

export default MessageHeader;
