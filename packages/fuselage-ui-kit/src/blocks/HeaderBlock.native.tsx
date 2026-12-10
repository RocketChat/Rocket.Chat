import fontTokens from '@rocket.chat/fuselage-tokens/dist/font.json';
import * as UiKit from '@rocket.chat/ui-kit';
import { memo, useContext } from 'react';
import { Text } from 'react-native';

import { UiKitContext } from '../native/context';
import type { BlockProps } from '../utils/BlockProps';

export type HeaderBlockProps = BlockProps<UiKit.HeaderBlock>;

const HeaderBlock = ({ block, surfaceRenderer }: HeaderBlockProps) => {
	const { theme } = useContext(UiKitContext);
	return (
		<Text style={{ fontSize: 18, fontWeight: '700', color: fontTokens[theme].titlesLabels }}>
			{surfaceRenderer.renderTextObject(block.text, 0, UiKit.BlockContext.NONE)}
		</Text>
	);
};

export default memo(HeaderBlock);
