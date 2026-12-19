import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { useColorScheme } from 'react-native';
import { Text } from 'react-native';

import { useItemContext } from './ItemContext';
import type { ItemMetaProps } from './ItemMeta';

export type { ItemMetaProps } from './ItemMeta';

const ItemMeta = ({ children }: ItemMetaProps) => {
	const { highlighted } = useItemContext();
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	const color = highlighted ? fontTokens[theme].titlesLabels : fontTokens[theme].secondaryInfo;

	return (
		<Text style={{ color, fontSize: 12, lineHeight: 16, flexShrink: 0 }}>
			{children}
		</Text>
	);
};

export default ItemMeta;
