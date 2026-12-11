import { styled, View } from '@tamagui/core';
import type { ReactNode } from 'react';

export type MessageLeftContainerProps = {
	children?: ReactNode;
};

const LeftContainerFrame = styled(View, {
	flexDirection: 'column',
	alignItems: 'flex-end',
	justifyContent: 'center',
	flexShrink: 0,
	flexGrow: 0,
	width: 36,
});

const MessageLeftContainer = ({ children }: MessageLeftContainerProps) => <LeftContainerFrame>{children}</LeftContainerFrame>;

export default MessageLeftContainer;
