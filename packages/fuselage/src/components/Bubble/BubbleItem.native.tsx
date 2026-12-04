import type { Keys as IconName } from '@rocket.chat/icons';
import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Icon } from '../Icon';

type BubbleItemProps = {
	label?: ReactNode;
	secondary?: boolean;
	icon?: IconName;
	[key: string]: unknown;
};

export const BubbleItem = ({ secondary: _secondary, label, icon, ...props }: BubbleItemProps) => (
	<View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 }} {...props}>
		{icon && <Icon name={icon} size='x16' />}
		{label && <Text style={{ marginLeft: icon ? 4 : 0 }}>{label}</Text>}
	</View>
);
