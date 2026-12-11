import type { ReactNode } from 'react';
import { View } from 'react-native';

export type FieldRowProps = {
	children?: ReactNode;
	justify?: 'end';
};

const FieldRow = ({ children, justify }: FieldRowProps) => (
	<View
		style={{
			flexDirection: 'row',
			justifyContent: justify === 'end' ? 'flex-end' : 'space-between',
			alignItems: 'center',
			flexShrink: 1,
			marginTop: 4,
			marginBottom: 2,
		}}
	>
		{children}
	</View>
);

export default FieldRow;
