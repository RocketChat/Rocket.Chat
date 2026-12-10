import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Pressable, Text } from 'react-native';

const font = fontTokens.light;

export type LinkButtonProps = {
	children?: ReactNode;
	disabled?: boolean;
	onPress?: () => void;
	testID?: string;
};

function LinkButton({ children, disabled, onPress, testID }: LinkButtonProps) {
	return (
		<Pressable onPress={onPress} disabled={disabled} testID={testID}>
			<Text style={{ color: disabled ? font.disabled : font.info, fontSize: 14, textDecorationLine: 'underline' }}>{children}</Text>
		</Pressable>
	);
}

export default LinkButton;
