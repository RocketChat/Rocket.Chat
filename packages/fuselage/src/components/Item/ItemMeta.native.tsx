import { styled, Text } from '@tamagui/core';

import { useItemContext } from './ItemContext';

export type ItemMetaProps = {
	children?: import('react').ReactNode;
};

const ItemMetaFrame = styled(Text, {
	color: '$rcx-font-secondary-info',
	fontSize: 12,
	lineHeight: 16,
	fontWeight: '400',
	flexShrink: 0,

	variants: {
		highlighted: {
			true: {
				color: '$rcx-font-titles-labels',
				fontWeight: '500',
			},
		},
	} as const,
});

const ItemMeta = ({ children }: ItemMetaProps) => {
	const { highlighted } = useItemContext();
	return <ItemMetaFrame highlighted={highlighted}>{children}</ItemMetaFrame>;
};

export default ItemMeta;
