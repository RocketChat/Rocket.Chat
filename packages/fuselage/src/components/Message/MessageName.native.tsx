import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';

export type MessageNameProps = {
	children?: ReactNode;
};

const MessageName = ({ children }: MessageNameProps) => {
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	return (
		<Text style={{ color: fontTokens[theme].titlesLabels, fontSize: 14, lineHeight: 20, fontWeight: '700' }} numberOfLines={1}>
			{children}
		</Text>
	);
};

export default MessageName;
