import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { Markup } from '@rocket.chat/gazzodown';
import { parse } from '@rocket.chat/message-parser';
import * as UiKit from '@rocket.chat/ui-kit';
import { memo, useMemo, useContext } from 'react';
import { Text } from 'react-native';

import { UiKitContext } from './context';

const Mrkdwn = memo(function Mrkdwn({ text }: { text: string }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const md = useMemo(() => {
		try {
			return parse(text);
		} catch {
			return undefined;
		}
	}, [text]);

	return md ? <Markup tokens={md} /> : <Text style={{ fontSize: 14, lineHeight: 20, color: font.default }}>{text}</Text>;
});

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
function PlainText({ text, context }: { text: string; context: UiKit.BlockContext }) {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const isContext = context === UiKit.BlockContext.CONTEXT;
	return (
		<Text style={isContext ? { fontSize: 12, lineHeight: 16, color: font.hint } : { fontSize: 14, lineHeight: 20, color: font.default }}>
			{text}
		</Text>
	);
}

export const renderTextObject = (textObject: UiKit.TextObject, context: UiKit.BlockContext, index: number) => {
	if (context === UiKit.BlockContext.BLOCK || typeof textObject?.text !== 'string') return null;

	if (textObject.type === 'mrkdwn') return <Mrkdwn key={index} text={textObject.text} />;

	return <PlainText key={index} text={textObject.text} context={context} />;
};
