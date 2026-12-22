import { styled, View } from '@tamagui/core';

export type ItemMediaProps = {
	children?: import('react').ReactNode;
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
			icon: { width: '$x20', height: '$x20' },
			slot: { minWidth: '$x20', minHeight: '$x20' },
		},
	} as const,
});

const ItemMedia = ({ children, variant = 'default' }: ItemMediaProps) => (
	<ItemMediaFrame variant={variant}>{children}</ItemMediaFrame>
);

export default ItemMedia;
