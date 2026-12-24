import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { memo } from 'react';
import { Text, useColorScheme } from 'react-native';

import type { MessagePartContract } from './Message.contract';

export type MessageNameProps = Pick<MessagePartContract, 'children'>;

const MessageName = ({ children }: MessageNameProps) => {
	const colors = fontTokens[useColorScheme() === 'dark' ? 'dark' : 'light'];
	return (
		<Text style={{ color: colors.titlesLabels, fontSize: 14, lineHeight: 20, fontWeight: '700' }} numberOfLines={1}>
			{children}
		</Text>
	);
};

export default memo(MessageName);
