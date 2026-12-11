import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import { toCanonicalElementType } from '@rocket.chat/ui-kit';
import type * as UiKit from '@rocket.chat/ui-kit';
import { memo, useContext, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { UiKitContext } from '../native/context';
import type { BlockProps } from '../utils/BlockProps';

export type SectionBlockProps = BlockProps<UiKit.SectionBlock>;

const SectionBlock = ({ block, surfaceRenderer }: SectionBlockProps) => {
	const { text, fields } = block;
	const { theme } = useContext(UiKitContext);
	const textStyle = [styles.text, { color: fontTokens[theme].default }];

	const accessoryElement = useMemo(
		() => (block.accessory ? { appId: block.appId, blockId: block.blockId, ...block.accessory } : undefined),
		[block.appId, block.blockId, block.accessory],
	);

	const accessoryType = block.accessory && toCanonicalElementType(block.accessory.type);
	if (accessoryType === 'checkbox' || accessoryType === 'radio_button') {
		return (
			<View>
				{text && <Text style={textStyle}>{surfaceRenderer.renderTextObject(text, 0)}</Text>}
				{Array.isArray(fields) && (
					<View style={styles.fields}>
						{fields.map((field, i) => (
							<View key={i} style={styles.field}>
								{surfaceRenderer.renderTextObject(field, i)}
							</View>
						))}
					</View>
				)}
				{accessoryElement && (
					<View style={styles.accessoryBelow}>{surfaceRenderer.renderSectionAccessoryBlockElement(accessoryElement, 0)}</View>
				)}
			</View>
		);
	}

	return (
		<View style={styles.row}>
			<View style={styles.content}>
				{text && <Text style={textStyle}>{surfaceRenderer.renderTextObject(text, 0)}</Text>}
				{Array.isArray(fields) && (
					<View style={styles.fields}>
						{fields.map((field, i) => (
							<View key={i} style={styles.field}>
								{surfaceRenderer.renderTextObject(field, i)}
							</View>
						))}
					</View>
				)}
			</View>
			{accessoryElement && <View style={styles.accessory}>{surfaceRenderer.renderSectionAccessoryBlockElement(accessoryElement, 0)}</View>}
		</View>
	);
};

// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
const styles = StyleSheet.create({
	row: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
	content: { flex: 1, gap: 8, minWidth: 0 },
	text: { fontSize: 14 },
	fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
	field: { minWidth: '45%' },
	accessory: { flexShrink: 0, maxWidth: '50%' },
	accessoryBelow: { marginTop: 4 },
});

export default memo(SectionBlock);
