import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { useContext } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { UiKitContext } from '../native/context';
import type { BlockProps } from '../utils/BlockProps';

export type CalloutBlockProps = BlockProps<UiKit.CalloutBlock>;

const variantColors: Record<string, string> = {
	info: '#156ff5',
	warning: '#ffd21f',
	danger: '#f5455c',
	success: '#2de0a5',
};

const CalloutBlock = ({ block, surfaceRenderer }: CalloutBlockProps) => {
	const { theme } = useContext(UiKitContext);
	const font = fontTokens[theme];
	const color = variantColors[block.variant ?? 'info'] ?? variantColors.info;
	return (
		<View style={[styles.callout, { borderLeftColor: color }]}>
			{block.title && <Text style={[styles.title, { color: font.titlesLabels }]}>{block.title.text}</Text>}
			<View style={styles.row}>
				<Text style={[styles.text, { color: font.default }]}>
					{surfaceRenderer.renderTextObject(block.text, 0, UiKit.BlockContext.NONE)}
				</Text>
				{block.accessory && surfaceRenderer.renderSectionAccessoryBlockElement(block.accessory, 0)}
			</View>
		</View>
	);
};

// oxlint-disable-next-line typescript/no-unsafe-call -- react-native types unresolved in the lint environment
const styles = StyleSheet.create({
	callout: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 8, gap: 4 },
	title: { fontSize: 14, fontWeight: '600' },
	row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	text: { flex: 1, fontSize: 14 },
});

export default CalloutBlock;
