import type { ReactNode } from 'react';
import { View } from 'react-native';

export type ItemContentProps = {
	children?: ReactNode;
};

const ItemContent = ({ children }: ItemContentProps) => (
	<View style={{ flexDirection: 'column', flexShrink: 1, flexGrow: 1, minWidth: 0 }}>{children}</View>
);

export default ItemContent;
