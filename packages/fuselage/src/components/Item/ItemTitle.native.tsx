import { styled, Text } from '@tamagui/core';

import { useItemContext } from './ItemContext';

export type ItemTitleProps = {
	children?: import('react').ReactNode;
};

const ItemTitleFrame = styled(Text, {
	color: '$rcx-font-default',
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '400',
	flexShrink: 1,
	flexGrow: 1,

	variants: {
		highlighted: {
			true: {
				color: '$rcx-font-titles-labels',
				fontWeight: '500',
			},
		},
	} as const,
});

const ItemTitle = ({ children }: ItemTitleProps) => {
	const { highlighted } = useItemContext();
	return (
		<ItemTitleFrame highlighted={highlighted} numberOfLines={1}>
			{children}
		</ItemTitleFrame>
	);
};

export default ItemTitle;
