import { memo, useMemo } from 'react';
import { Text } from 'react-native';
import { parse } from '@rocket.chat/message-parser';
import * as UiKit from '@rocket.chat/ui-kit';
import { Markup } from '@rocket.chat/gazzodown';

const body = { fontSize: 14, lineHeight: 20, color: '#2f343d' } as const;
const contextText = { fontSize: 12, lineHeight: 16, color: '#6c727a' } as const;

const Mrkdwn = memo(function Mrkdwn({ text }: { text: string }) {
	const md = useMemo(() => {
		try {
			return parse(text);
		} catch {
			return undefined;
		}
	}, [text]);

	return md ? <Markup tokens={md} /> : <Text style={body}>{text}</Text>;
});

export const renderTextObject = (textObject: UiKit.TextObject, context: UiKit.BlockContext, index: number) => {
	if (context === UiKit.BlockContext.BLOCK || typeof textObject?.text !== 'string') return null;

	if (textObject.type === 'mrkdwn') return <Mrkdwn key={index} text={textObject.text} />;

	return (
		<Text key={index} style={context === UiKit.BlockContext.CONTEXT ? contextText : body}>
			{textObject.text}
		</Text>
	);
};
