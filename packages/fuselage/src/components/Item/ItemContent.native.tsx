import { styled, View } from '@tamagui/core';
import type { ReactNode } from 'react';

export type ItemContentProps = {
	children?: ReactNode;
};

const ItemContentFrame = styled(View, {
	flexDirection: 'column',
	flexGrow: 1,
	flexShrink: 1,
	minWidth: 0,
});

const ItemContent = ({ children }: ItemContentProps) => <ItemContentFrame>{children}</ItemContentFrame>;

export default ItemContent;
