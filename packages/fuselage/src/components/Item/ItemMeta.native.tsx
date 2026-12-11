import { styled, Text } from '@tamagui/core';

import { useItemContext } from './ItemContext';
import type { ItemMetaProps } from './ItemMeta';

export type { ItemMetaProps } from './ItemMeta';

const Frame = styled(Text, {
	color: '$rcx-font-secondary-info',
	fontSize: 12,
	lineHeight: 16,
	flexShrink: 0,

	variants: {
		highlighted: {
			true: { color: '$rcx-font-titles-labels' },
		},
	} as const,
});

const ItemMeta = ({ children }: ItemMetaProps) => {
	const { highlighted } = useItemContext();

	return <Frame highlighted={highlighted}>{children}</Frame>;
};

export default ItemMeta;
