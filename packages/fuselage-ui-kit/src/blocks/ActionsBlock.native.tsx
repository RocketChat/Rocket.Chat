import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import surfaceTokens from '@rocket.chat/fuselage-tokens/dist/surface.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { memo, useCallback, useContext, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { UiKitContext } from '../native/context';
import type { BlockProps } from '../utils/BlockProps';

export type ActionsBlockProps = BlockProps<UiKit.ActionsBlock>;

const ActionsBlock = ({ block, surfaceRenderer }: ActionsBlockProps) => {
	const { theme } = useContext(UiKitContext);
	const [showMoreVisible, setShowMoreVisible] = useState(() => block.elements.length > 5);

	const handleShowMore = useCallback(() => setShowMoreVisible(false), []);

	const actionElements = useMemo(
		() =>
			(showMoreVisible ? block.elements.slice(0, 5) : block.elements)
				.filter((element): element is NonNullable<typeof element> => element != null)
				.map((element) => ({
					...element,
					appId: element.appId ?? block.appId,
					blockId: element.blockId ?? block.blockId,
				})),
		[block.appId, block.blockId, block.elements, showMoreVisible],
	);

	return (
		<View style={styles.actions}>
			{actionElements.map((element, i) => (
				<View key={`${i}:${element.actionId}`}>{surfaceRenderer.renderActionsBlockElement(element, i)}</View>
			))}
			{showMoreVisible && (
				<Pressable
					accessibilityRole='button'
					style={[styles.showMore, { backgroundColor: surfaceTokens[theme].neutral }]}
					onPress={handleShowMore}
				>
					<Text style={[styles.showMoreText, { color: fontTokens[theme].hint }]}>Show more...</Text>
				</Pressable>
			)}
		</View>
	);
};

// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
const styles = StyleSheet.create({
	actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
	showMore: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4 },
	showMoreText: { fontSize: 12 },
});

export default memo(ActionsBlock);
