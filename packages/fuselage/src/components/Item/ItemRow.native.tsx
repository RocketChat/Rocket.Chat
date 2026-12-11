import { styled, View } from '@tamagui/core';
import type { ReactNode } from 'react';

export type ItemRowProps = {
	children?: ReactNode;
};

const ItemRowFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	flexShrink: 1,
	minWidth: 0,
	gap: 4,
});

const ItemRow = ({ children }: ItemRowProps) => <ItemRowFrame>{children}</ItemRowFrame>;

export default ItemRow;
