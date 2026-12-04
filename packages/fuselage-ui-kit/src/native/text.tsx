import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { Markup } from '@rocket.chat/gazzodown';
import { parse } from '@rocket.chat/message-parser';
import * as UiKit from '@rocket.chat/ui-kit';
import { memo, useMemo } from 'react';
import { Text } from 'react-native';

const font = fontTokens.light;
const body = { fontSize: 14, lineHeight: 20, color: font.default } as const;
const contextText = { fontSize: 12, lineHeight: 16, color: font.hint } as const;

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
