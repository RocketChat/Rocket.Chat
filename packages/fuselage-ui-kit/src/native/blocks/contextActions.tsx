import type * as UiKit from '@rocket.chat/ui-kit';
import { View } from 'react-native';

import type { NativeSurfaceRenderer } from '../UiKitMessage';

export function ContextActionsBlock({ block, renderer }: { block: UiKit.ContextActionsBlock; renderer: NativeSurfaceRenderer }) {
	const elements = block.elements ?? [];

	return (
		<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
			{elements.map((el, i) => renderer.renderActionsBlockElement(el as UiKit.BlockElement, i))}
		</View>
	);
}
