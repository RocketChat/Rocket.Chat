import strokeTokens from '@rocket.chat/fuselage-tokens/dist/stroke.json';
import type * as UiKit from '@rocket.chat/ui-kit';
import { memo, useContext } from 'react';
import { View } from 'react-native';

import { UiKitContext } from '../native/context';
import type { BlockProps } from '../utils/BlockProps';

export type DividerBlockProps = BlockProps<UiKit.DividerBlock>;

const DividerBlock = (_props: DividerBlockProps) => {
	const { theme } = useContext(UiKitContext);
	return <View style={{ height: 1, backgroundColor: strokeTokens[theme].extraLight, marginVertical: 4 }} />;
};

export default memo(DividerBlock);
