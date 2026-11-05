import { Box } from '@rocket.chat/fuselage';
import type * as UiKit from '@rocket.chat/ui-kit';
import { memo, useMemo } from 'react';

import type { BlockProps } from '../utils/BlockProps.js';
import Item from './ContextBlock.Item.js';

export type ContextBlockProps = BlockProps<UiKit.ContextBlock>;

const ContextBlock = ({ className, block, surfaceRenderer }: ContextBlockProps) => {
	const itemElements = useMemo(
		() =>
			block.elements.map((element) => ({
				...element,
				appId: block.appId,
				blockId: block.blockId,
			})),
		[block.appId, block.blockId, block.elements],
	);

	return (
		<Box className={className} display='flex' alignItems='center' columnGap={8}>
			{itemElements.map((element, i) => (
				<Item key={i} block={element} surfaceRenderer={surfaceRenderer} index={i} />
			))}
		</Box>
	);
};

export default memo(ContextBlock);
