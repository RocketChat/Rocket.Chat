import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';

export type FieldHintProps = {
	children?: ReactNode;
};

const FieldHint = ({ children }: FieldHintProps) => {
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	return (
		<Text style={{ marginVertical: 2, color: fontTokens[theme].secondaryInfo, fontSize: 12, lineHeight: 16, fontWeight: '400' }}>
			{children}
		</Text>
	);
};

export default FieldHint;
