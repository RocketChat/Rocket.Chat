import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';

export type LabelBaseProps = {
	children?: ReactNode;
	disabled?: boolean;
	required?: boolean;
	field?: boolean;
};

function LabelBase({ children, disabled, required }: LabelBaseProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const font = fontTokens[scheme === 'dark' ? 'dark' : 'light'];

	return (
		<Text
			style={{
				fontSize: 14,
				lineHeight: 20,
				fontWeight: '500',
				color: disabled ? font.secondaryInfo : font.default,
				alignSelf: 'flex-start',
			}}
		>
			{children}
			{required ? <Text style={{ color: font.danger, marginLeft: 4 }}>*</Text> : null}
		</Text>
	);
}

export default LabelBase;
