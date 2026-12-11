import { styled, View } from '@tamagui/core';
import { createContext, type ReactNode } from 'react';

export const FieldContext = createContext(false);

export type FieldProps = {
	children?: ReactNode;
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
