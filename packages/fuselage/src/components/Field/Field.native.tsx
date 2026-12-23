import type { ReactNode } from 'react';
import { createContext } from 'react';
import { View } from 'react-native';

export const FieldContext = createContext(false);

export type FieldProps = {
	children?: ReactNode;
};

function Field({ children }: FieldProps) {
	return (
		<FieldContext.Provider value={true}>
			<View style={{ flexDirection: 'column', alignItems: 'stretch', flexShrink: 0, width: '100%' }}>{children}</View>
		</FieldContext.Provider>
	);
}

export default Field;
