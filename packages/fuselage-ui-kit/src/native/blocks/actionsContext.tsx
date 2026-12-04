import buttonTokens from '@rocket.chat/fuselage-tokens/dist/button.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import type { BlockProps } from './layout';

const btn = buttonTokens.light;

const collapsedCount = 5;

export function ActionsBlock({ block, renderer }: BlockProps<UiKit.ActionsBlock>) {
	const [collapsed, setCollapsed] = useState(() => Array.isArray(block.elements) && block.elements.length > collapsedCount);
	if (!Array.isArray(block.elements)) return null;

	const elements = (collapsed ? block.elements.slice(0, collapsedCount) : block.elements).map((element) =>
		// oxlint-disable-next-line typescript/no-unsafe-return -- react-native types unavailable in web workspace
		typeof element === 'object' && element !== null
			? { ...element, appId: element.appId ?? block.appId, blockId: element.blockId ?? block.blockId }
			: element,
	);

	return (
		<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
			{elements.map((element, i) => (
				<View key={i}>{renderer.renderActionsBlockElement(element, i)}</View>
			))}
			{collapsed && (
				<Pressable
					accessibilityRole='button'
					onPress={() => setCollapsed(false)}
					style={{ borderRadius: 4, backgroundColor: btn.backgroundSecondaryDefault, paddingHorizontal: 12, paddingVertical: 6 }}
				>
					<Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: btn.fontOnSecondary }}>Show more...</Text>
				</Pressable>
			)}
		</View>
	);
}

// oxlint-disable-next-line react/no-multi-comp -- native wrapper colocates related components
export function ContextBlock({ block, renderer }: BlockProps<UiKit.ContextBlock>) {
	if (!Array.isArray(block.elements)) return null;

	return (
		<View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 }}>
			{block.elements.map((element, i) => (
				<View key={i} style={{ flexShrink: 1 }}>
					{renderer.renderContextBlockElement({ ...element, appId: block.appId, blockId: block.blockId }, i)}
				</View>
			))}
		</View>
	);
}
