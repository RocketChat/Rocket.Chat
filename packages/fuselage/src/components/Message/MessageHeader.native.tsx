import { styled, View } from '@tamagui/core';

import { MessageHeaderContext } from './MessageContext';

export type MessageHeaderProps = {
	children?: import('react').ReactNode;
};

const HeaderFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	gap: '$x4',
});

const MessageHeader = ({ children }: MessageHeaderProps) => (
	<MessageHeaderContext.Provider value>
		<HeaderFrame>{children}</HeaderFrame>
	</MessageHeaderContext.Provider>
);

export default MessageHeader;
