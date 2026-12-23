import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { memo } from 'react';
import { Text, useColorScheme } from 'react-native';

import type { MessageBodyContract } from './Message.contract';

export type MessageBodyProps = Pick<MessageBodyContract, 'children' | 'clamp'>;

const MessageBody = ({ children, clamp }: MessageBodyProps) => {
	const colors = fontTokens[useColorScheme() === 'dark' ? 'dark' : 'light'];
	return (
		<Text style={{ color: colors.default, fontSize: 14, lineHeight: 20, fontWeight: '400', paddingVertical: 2 }} numberOfLines={clamp ? 2 : undefined}>
			{children}
		</Text>
	);
};

export default memo(MessageBody);
