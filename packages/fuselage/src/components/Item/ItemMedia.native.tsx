import type { ReactNode } from 'react';
import { View } from 'react-native';

export type ItemMediaProps = {
	children?: ReactNode;
	variant?: 'default' | 'icon' | 'slot';
};

const variantStyles = {
	default: {},
	icon: { width: 20, height: 20 },
	slot: { minWidth: 20, minHeight: 20 },
} as const;

const ItemMedia = ({ children, variant = 'default' }: ItemMediaProps) => (
	<View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexShrink: 0, flexGrow: 0, ...variantStyles[variant] }}>
		{children}
	</View>
);

export default ItemMedia;
