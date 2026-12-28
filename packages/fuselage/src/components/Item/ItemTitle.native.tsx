import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';

import { useItemContext } from './ItemContext';

export type ItemTitleProps = {
	children?: ReactNode;
};

const ItemTitle = ({ children }: ItemTitleProps) => {
	const { highlighted } = useItemContext();
	const colors = fontTokens[useColorScheme() === 'dark' ? 'dark' : 'light'];
	return (
		<Text
			style={{
				color: highlighted ? colors.titlesLabels : colors.default,
				fontSize: 14,
				lineHeight: 20,
				fontWeight: highlighted ? '500' : '400',
				flexShrink: 1,
				flexGrow: 1,
			}}
			numberOfLines={1}
		>
			{children}
		</Text>
	);
};

export default ItemTitle;
