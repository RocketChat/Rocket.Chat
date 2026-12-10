import * as UiKit from '@rocket.chat/ui-kit';
import { StyleSheet, Text, View } from 'react-native';

import type { BlockProps } from '../utils/BlockProps';

export type AlertBlockProps = BlockProps<UiKit.AlertBlock>;

const levelColors: Record<string, string> = {
	info: '#156ff5',
	warning: '#ffd21f',
	error: '#f5455c',
	success: '#2de0a5',
	default: '#6c727a',
};

const AlertBlock = ({ block, surfaceRenderer }: AlertBlockProps) => {
	const color = levelColors[block.level ?? 'default'] ?? levelColors.default;
	return (
		<View style={[styles.alert, { borderLeftColor: color }]}>
			<Text style={styles.text}>{surfaceRenderer.renderTextObject(block.text, 0, UiKit.BlockContext.NONE)}</Text>
		</View>
	);
};

const styles = StyleSheet.create({
	alert: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 8 },
	text: { fontSize: 14, color: '#2f343d' },
});

export default AlertBlock;
