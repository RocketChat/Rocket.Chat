import * as UiKit from '@rocket.chat/ui-kit';
import { memo } from 'react';
import { StyleSheet, Text } from 'react-native';

import type { BlockProps } from '../utils/BlockProps';

export type HeaderBlockProps = BlockProps<UiKit.HeaderBlock>;

const HeaderBlock = ({ block, surfaceRenderer }: HeaderBlockProps) => (
	<Text style={styles.header}>
		{surfaceRenderer.renderTextObject(block.text, 0, UiKit.BlockContext.NONE)}
	</Text>
);

const styles = StyleSheet.create({
	header: { fontSize: 18, fontWeight: '700', color: '#1f2329' },
});

export default memo(HeaderBlock);
