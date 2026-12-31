import * as UiKit from '@rocket.chat/ui-kit';
import type { ReactElement } from 'react';
import { View } from 'react-native';

export type BlockProps<T> = { block: T; renderer: UiKit.SurfaceRenderer<ReactElement> };

export function ContextBlock({ block, renderer }: BlockProps<UiKit.ContextBlock>) {
	const elements = Array.isArray(block.elements) ? block.elements : [];

	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 8 }}>
			{elements.map((element, i) => {
				const rendered = renderer.renderContextBlockElement({ appId: block.appId, blockId: block.blockId, ...element }, i);
				return rendered ? (
					<View key={i} style={canWrap(element) ? { flexShrink: 1 } : undefined}>
						{rendered}
					</View>
				) : null;
			})}
		</View>
	);
}

// Yoga has no `min-width: auto`: an item that shrinks goes below its content, so only text that has somewhere to break may shrink
const canWrap = (element: UiKit.ContextBlock['elements'][number]) =>
	(element.type === 'plain_text' || element.type === 'mrkdwn') && typeof element.text === 'string' && /\s/.test(element.text);

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function MarkdownBlock({ block, renderer }: BlockProps<UiKit.MarkdownBlock>) {
	if (typeof block.text !== 'string') return null;
	return <View style={{ minWidth: 0 }}>{renderer.renderTextObject({ type: 'mrkdwn', text: block.text }, 0, UiKit.BlockContext.NONE)}</View>;
}
