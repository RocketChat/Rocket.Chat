import { styled, Text } from '@tamagui/core';
import { memo } from 'react';

import type { MessageBodyContract } from './Message.contract';

export type MessageBodyProps = Pick<MessageBodyContract, 'children' | 'clamp'>;

const BodyFrame = styled(Text, {
	color: '$rcx-font-default',
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '400',
	paddingVertical: 2,
});

const MessageBody = ({ children, clamp }: MessageBodyProps) => (
	<BodyFrame numberOfLines={clamp ? 2 : undefined}>{children}</BodyFrame>
);

export default memo(MessageBody);
