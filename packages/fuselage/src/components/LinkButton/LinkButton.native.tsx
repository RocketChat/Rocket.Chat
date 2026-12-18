import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Pressable, Text, useColorScheme } from 'react-native';

export type LinkButtonProps = {
	children?: ReactNode;
	disabled?: boolean;
	onPress?: () => void;
	testID?: string;
};

function LinkButton({ children, disabled, onPress, testID }: LinkButtonProps) {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const themeKey = scheme === 'dark' ? 'dark' : 'light';
	const font = fontTokens[themeKey];
	return (
		<Pressable onPress={onPress} disabled={disabled} testID={testID}>
			<Text
				style={{
					color: disabled ? font.disabled : font.info,
					fontSize: 14,
					textDecorationLine: 'underline',
				}}
			>
				{children}
			</Text>
		</Pressable>
	);
}

export default LinkButton;
