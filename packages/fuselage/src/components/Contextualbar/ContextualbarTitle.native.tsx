import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';

export type ContextualbarTitleProps = {
	children?: ReactNode;
};

const ContextualbarTitle = ({ children }: ContextualbarTitleProps) => {
	// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
	const scheme = useColorScheme();
	const font = fontTokens[scheme === 'dark' ? 'dark' : 'light'];

	return (
		<Text
			numberOfLines={1}
			style={{
				flexGrow: 1,
				flexShrink: 1,
				fontSize: 14,
				lineHeight: 20,
				fontWeight: '700',
				color: font.default,
			}}
		>
			{children}
		</Text>
	);
};

export default ContextualbarTitle;
