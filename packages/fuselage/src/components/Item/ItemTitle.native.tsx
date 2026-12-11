import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { Text, useColorScheme } from 'react-native';

import { useItemContext } from './ItemContext';
import type { ItemTitleProps } from './ItemTitle';

export type { ItemTitleProps } from './ItemTitle';

const ItemTitle = ({ children }: ItemTitleProps) => {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const font = fontTokens[scheme === 'dark' ? 'dark' : 'light'];
	const { highlighted } = useItemContext();

	return (
		<Text
			numberOfLines={1}
			style={{
				flexShrink: 1,
				flexGrow: 1,
				fontSize: 14,
				lineHeight: 20,
				color: highlighted ? font.titlesLabels : font.default,
				fontWeight: highlighted ? '500' : '400',
			}}
		>
			{children}
		</Text>
	);
};

export default ItemTitle;
