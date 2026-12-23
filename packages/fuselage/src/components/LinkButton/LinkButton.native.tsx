import type { ReactNode } from 'react';

import { Pressable, styled, Text } from '../../primitives';

export type LinkButtonProps = {
	children?: ReactNode;
	disabled?: boolean;
	onPress?: () => void;
	testID?: string;
};

const LinkButtonFrame = styled(Text, {
	fontSize: 14,
	textDecorationLine: 'underline',
	variants: {
		look: { enabled: { color: 'rcx-font-info' }, disabled: { color: 'rcx-font-disabled' } },
	},
});

function LinkButton({ children, disabled, onPress, testID }: LinkButtonProps) {
	return (
		<Pressable press={{ disabled, testID, onPress: () => onPress?.() }}>
			<LinkButtonFrame look={disabled ? 'disabled' : 'enabled'}>{children}</LinkButtonFrame>
		</Pressable>
	);
}

export default LinkButton;
