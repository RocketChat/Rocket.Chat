import { styled, Text } from '@tamagui/core';
import type { ReactNode } from 'react';

export type MessageBodyProps = {
	children?: ReactNode;
};

const BodyFrame = styled(Text, {
	color: '$rcx-font-default',
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '400',
	paddingVertical: 2,
});

const MessageBody = ({ children }: MessageBodyProps) => <BodyFrame>{children}</BodyFrame>;

export default MessageBody;
