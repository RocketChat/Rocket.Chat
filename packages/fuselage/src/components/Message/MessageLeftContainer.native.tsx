import { styled, View } from '@tamagui/core';

export type MessageLeftContainerProps = {
	children?: import('react').ReactNode;
};

const LeftContainerFrame = styled(View, {
	flexDirection: 'column',
	alignItems: 'flex-end',
	justifyContent: 'center',
	flexShrink: 0,
	flexGrow: 0,
	width: '$x36',
});

const MessageLeftContainer = ({ children }: MessageLeftContainerProps) => (
	<LeftContainerFrame>{children}</LeftContainerFrame>
);

export default MessageLeftContainer;
