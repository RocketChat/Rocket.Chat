import type * as UiKit from '@rocket.chat/ui-kit';
import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { BlockProps } from '../utils/BlockProps';

export type ContextActionsBlockProps = BlockProps<UiKit.ContextActionsBlock>;

const ContextActionsBlock = ({ block, surfaceRenderer }: ContextActionsBlockProps) => {
	const elements = useMemo(
		() =>
			block.elements.map((element) => ({
				...element,
				appId: element.appId ?? block.appId,
				blockId: element.blockId ?? block.blockId,
			})),
		[block.appId, block.blockId, block.elements],
	);

	return (
		<View style={styles.container}>
			{elements.map((element, index) => (
				<View key={index}>{surfaceRenderer.renderActionsBlockElement(element, index)}</View>
			))}
		</View>
	);
};

// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
const styles = StyleSheet.create({
	container: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4 },
});

export default memo(ContextActionsBlock);
