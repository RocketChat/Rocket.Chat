import { styled, View } from '@tamagui/core';

export type ItemContentProps = {
	children?: import('react').ReactNode;
};

const ItemContentFrame = styled(View, {
	flexDirection: 'column',
	flexShrink: 1,
	flexGrow: 1,
	minWidth: 0,
});

const ItemContent = ({ children }: ItemContentProps) => <ItemContentFrame>{children}</ItemContentFrame>;

export default ItemContent;
