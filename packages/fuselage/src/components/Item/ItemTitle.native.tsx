import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { Text, useColorScheme } from 'react-native';

import { useItemContext } from './ItemContext';
import type { ItemTitleProps } from './ItemTitle';

export type { ItemTitleProps } from './ItemTitle';

const ItemTitle = ({ children }: ItemTitleProps) => {
	const { highlighted } = useItemContext();
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	const color = highlighted ? fontTokens[theme].titlesLabels : fontTokens[theme].default;

	return (
		<Text
			style={{ color, fontSize: 14, lineHeight: 20, fontWeight: highlighted ? '500' : '400', flexShrink: 1, flexGrow: 1 }}
			numberOfLines={1}
		>
			{children}
		</Text>
	);
};

export default ItemTitle;
