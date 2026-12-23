import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';

export type FieldErrorProps = {
	children?: ReactNode;
};

const FieldError = ({ children }: FieldErrorProps) => {
	const colors = fontTokens[useColorScheme() === 'dark' ? 'dark' : 'light'];
	return <Text style={{ marginVertical: 2, color: colors.danger, fontSize: 12, lineHeight: 16, fontWeight: '400' }}>{children}</Text>;
};

export default FieldError;
