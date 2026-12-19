import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import type { ReactNode } from 'react';
import { Text, useColorScheme } from 'react-native';

export type MessageBodyProps = {
	children?: ReactNode;
};

const MessageBody = ({ children }: MessageBodyProps) => {
	const scheme = useColorScheme();
	const theme = scheme === 'dark' ? 'dark' : 'light';
	return (
		<Text style={{ color: fontTokens[theme].default, fontSize: 14, lineHeight: 20, fontWeight: '400', paddingVertical: 2 }}>
			{children}
		</Text>
	);
};

export default MessageBody;
