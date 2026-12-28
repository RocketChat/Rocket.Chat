import type { ReactNode } from 'react';
import { View } from 'react-native';

export type MessageLeftContainerProps = {
	children?: ReactNode;
};

const MessageLeftContainer = ({ children }: MessageLeftContainerProps) => (
	<View style={{ flexDirection: 'column', alignItems: 'flex-end', justifyContent: 'center', flexShrink: 0, flexGrow: 0, width: 36 }}>
		{children}
	</View>
);

export default MessageLeftContainer;
