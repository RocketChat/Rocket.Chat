import { styled, View } from '@tamagui/core';

export type ItemRowProps = {
	children?: import('react').ReactNode;
};

const ItemRowFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	flexShrink: 1,
	minWidth: 0,
	gap: '$x4',
});

const ItemRow = ({ children }: ItemRowProps) => <ItemRowFrame>{children}</ItemRowFrame>;

export default ItemRow;
