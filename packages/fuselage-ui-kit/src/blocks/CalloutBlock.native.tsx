import * as UiKit from '@rocket.chat/ui-kit';
import { StyleSheet, Text, View } from 'react-native';

import type { BlockProps } from '../utils/BlockProps';

export type CalloutBlockProps = BlockProps<UiKit.CalloutBlock>;

const variantColors: Record<string, string> = {
	info: '#156ff5',
	warning: '#ffd21f',
	danger: '#f5455c',
	success: '#2de0a5',
};

const CalloutBlock = ({ block, surfaceRenderer }: CalloutBlockProps) => {
	const color = variantColors[block.variant ?? 'info'] ?? variantColors.info;
	return (
		<View style={[styles.callout, { borderLeftColor: color }]}>
			{block.title && <Text style={styles.title}>{block.title.text}</Text>}
			<View style={styles.row}>
				<Text style={styles.text}>{surfaceRenderer.renderTextObject(block.text, 0, UiKit.BlockContext.NONE)}</Text>
				{block.accessory && surfaceRenderer.renderSectionAccessoryBlockElement(block.accessory, 0)}
			</View>
		</View>
	);
};

const styles = StyleSheet.create({
	callout: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 8, gap: 4 },
	title: { fontSize: 14, fontWeight: '600', color: '#2f343d' },
	row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	text: { flex: 1, fontSize: 14, color: '#2f343d' },
});

export default CalloutBlock;
