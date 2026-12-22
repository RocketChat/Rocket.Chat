import { styled, View } from '@tamagui/core';
import { createContext } from 'react';

export const FieldContext = createContext(false);

export type FieldProps = {
	children?: import('react').ReactNode;
};

const FieldFrame = styled(View, {
	flexDirection: 'column',
	alignItems: 'stretch',
	flexShrink: 0,
	width: '100%',
});

function Field({ children }: FieldProps) {
	return (
		<FieldContext.Provider value={true}>
			<FieldFrame>{children}</FieldFrame>
		</FieldContext.Provider>
	);
}

export default Field;
