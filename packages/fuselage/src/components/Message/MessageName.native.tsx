import { styled, Text } from '@tamagui/core';
import { memo } from 'react';

import type { MessagePartContract } from './Message.contract';

export type MessageNameProps = Pick<MessagePartContract, 'children'>;

const NameFrame = styled(Text, {
	color: '$rcx-font-titles-labels',
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '700',
});

const MessageName = ({ children }: MessageNameProps) => <NameFrame numberOfLines={1}>{children}</NameFrame>;

export default memo(MessageName);
