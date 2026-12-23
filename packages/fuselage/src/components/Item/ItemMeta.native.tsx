import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';

import { useItemContext } from './ItemContext';

export type ItemMetaProps = {
	children?: ReactNode;
};

const ItemMeta = ({ children }: ItemMetaProps) => {
	const { highlighted } = useItemContext();
	const colors = fontTokens[useColorScheme() === 'dark' ? 'dark' : 'light'];
	return (
		<Text
			style={{
				color: highlighted ? colors.titlesLabels : colors.secondaryInfo,
				fontSize: 12,
				lineHeight: 16,
				fontWeight: highlighted ? '500' : '400',
				flexShrink: 0,
			}}
		>
			{children}
		</Text>
	);
};

export default ItemMeta;
