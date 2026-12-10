import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { UiKitContext } from '../native/context';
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
	const { theme } = useContext(UiKitContext);
	const color = levelColors[block.level ?? 'default'] ?? levelColors.default;
	return (
		<View style={[styles.alert, { borderLeftColor: color }]}>
			<Text style={[styles.text, { color: fontTokens[theme].default }]}>
				{surfaceRenderer.renderTextObject(block.text, 0, UiKit.BlockContext.NONE)}
			</Text>
		</View>
	);
};

// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
const styles = StyleSheet.create({
	alert: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 8 },
	text: { fontSize: 14 },
});

export default AlertBlock;
