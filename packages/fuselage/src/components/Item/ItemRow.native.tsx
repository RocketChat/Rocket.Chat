import type { ReactNode } from 'react';
import { View } from 'react-native';

export type ItemRowProps = {
	children?: ReactNode;
};

const ItemRow = ({ children }: ItemRowProps) => (
	<View style={{ flexDirection: 'row', alignItems: 'center', flexShrink: 1, minWidth: 0, gap: 4 }}>{children}</View>
);

export default ItemRow;
