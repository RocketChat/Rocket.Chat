import type * as UiKit from '@rocket.chat/ui-kit';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { BlockProps } from '../utils/BlockProps';

export type DividerBlockProps = BlockProps<UiKit.DividerBlock>;

const DividerBlock = (_props: DividerBlockProps) => <View style={styles.divider} />;

const styles = StyleSheet.create({
	divider: { height: 1, backgroundColor: '#ebecef', marginVertical: 4 },
});

export default memo(DividerBlock);
