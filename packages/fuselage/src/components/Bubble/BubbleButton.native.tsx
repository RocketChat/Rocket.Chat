import type { Keys as IconName } from '@rocket.chat/icons';
import type { ReactNode } from 'react';
import { Pressable, Text } from 'react-native';

import { Icon } from '../Icon';

type BubbleButtonProps = {
	onClick: () => void;
	label?: ReactNode;
	secondary?: boolean;
	icon?: IconName;
	[key: string]: unknown;
};

export const BubbleButton = ({ secondary: _secondary, label, onClick, icon, ...props }: BubbleButtonProps) => (
	<Pressable onPress={onClick} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 }} {...props}>
		{icon && <Icon name={icon} size='x16' />}
		{label && <Text style={{ marginLeft: icon ? 4 : 0 }}>{label}</Text>}
	</Pressable>
);
