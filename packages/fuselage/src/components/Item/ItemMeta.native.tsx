import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { Text, useColorScheme } from 'react-native';

import { useItemContext } from './ItemContext';
import type { ItemMetaProps } from './ItemMeta';

export type { ItemMetaProps } from './ItemMeta';

const ItemMeta = ({ children }: ItemMetaProps) => {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const font = fontTokens[scheme === 'dark' ? 'dark' : 'light'];
	const { highlighted } = useItemContext();

	return (
		<Text
			style={{
				flexShrink: 0,
				fontSize: 12,
				lineHeight: 16,
				color: highlighted ? font.titlesLabels : font.secondaryInfo,
			}}
		>
			{children}
		</Text>
	);
};

export default ItemMeta;
