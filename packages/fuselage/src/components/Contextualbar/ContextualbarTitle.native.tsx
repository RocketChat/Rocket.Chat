import { styled, Text } from '@tamagui/core';
import type { ReactNode } from 'react';

export type ContextualbarTitleProps = {
	children?: ReactNode;
};

const Frame = styled(Text, {
	flexGrow: 1,
	flexShrink: 1,
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '700',
	color: '$rcx-font-default',
});

const ContextualbarTitle = ({ children }: ContextualbarTitleProps) => <Frame numberOfLines={1}>{children}</Frame>;

export default ContextualbarTitle;
