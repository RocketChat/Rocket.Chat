import * as UiKit from '@rocket.chat/ui-kit';
import { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { BlockProps } from '../utils/BlockProps';

export type ActionsBlockProps = BlockProps<UiKit.ActionsBlock>;

const ActionsBlock = ({ block, surfaceRenderer }: ActionsBlockProps) => {
	const [showMoreVisible, setShowMoreVisible] = useState(() => block.elements.length > 5);

	const handleShowMore = useCallback(() => setShowMoreVisible(false), []);

	const actionElements = useMemo(
		() =>
			(showMoreVisible ? block.elements.slice(0, 5) : block.elements).map((element) => ({
				...element,
				appId: element.appId ?? block.appId,
				blockId: element.blockId ?? block.blockId,
			})),
		[block.appId, block.blockId, block.elements, showMoreVisible],
	);

	return (
		<View style={styles.actions}>
			{actionElements.map((element, i) => surfaceRenderer.renderActionsBlockElement(element, i))}
			{showMoreVisible && (
				<Pressable style={styles.showMore} onPress={handleShowMore}>
					<Text style={styles.showMoreText}>Show more...</Text>
				</Pressable>
			)}
		</View>
	);
};

const styles = StyleSheet.create({
	actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
	showMore: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4, backgroundColor: '#f2f3f5' },
	showMoreText: { fontSize: 12, color: '#6c727a' },
});

export default memo(ActionsBlock);
