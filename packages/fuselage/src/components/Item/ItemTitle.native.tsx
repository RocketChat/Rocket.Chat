import { styled, Text } from '@tamagui/core';

import { useItemContext } from './ItemContext';
import type { ItemTitleProps } from './ItemTitle';

export type { ItemTitleProps } from './ItemTitle';

const Frame = styled(Text, {
	color: '$rcx-font-default',
	fontSize: 14,
	lineHeight: 20,
	fontWeight: '400',
	flexShrink: 1,
	flexGrow: 1,

	variants: {
		highlighted: {
			true: { color: '$rcx-font-titles-labels', fontWeight: '500' },
		},
	} as const,
});

const ItemTitle = ({ children }: ItemTitleProps) => {
	const { highlighted } = useItemContext();

	return (
		<Frame numberOfLines={1} highlighted={highlighted}>
			{children}
		</Frame>
	);
};

export default ItemTitle;
