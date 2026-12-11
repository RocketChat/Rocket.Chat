import { styled, View } from '@tamagui/core';
import type { ReactNode } from 'react';

export type ItemMediaProps = {
	children?: ReactNode;
	variant?: 'default' | 'icon' | 'slot';
};

const ItemMediaFrame = styled(View, {
	flexDirection: 'row',
	alignItems: 'center',
	justifyContent: 'center',
	flexShrink: 0,
	flexGrow: 0,

	variants: {
		variant: {
			default: {},
			icon: { width: 20, height: 20 },
			slot: { minWidth: 20, minHeight: 20 },
		},
	} as const,
});

const ItemMedia = ({ children, variant = 'default' }: ItemMediaProps) => <ItemMediaFrame variant={variant}>{children}</ItemMediaFrame>;

export default ItemMedia;
