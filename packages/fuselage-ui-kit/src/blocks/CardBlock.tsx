import { Box } from '@rocket.chat/fuselage';
import type * as UiKit from '@rocket.chat/ui-kit';
import { memo } from 'react';

import CardView from './CardView.js';
import type { BlockProps } from '../utils/BlockProps.js';

export type CardBlockProps = BlockProps<UiKit.CardBlock>;

const CardBlock = ({ className, block, surfaceRenderer }: CardBlockProps) => (
	<Box className={className} display='flex'>
		<CardView block={block} surfaceRenderer={surfaceRenderer} />
	</Box>
);

export default memo(CardBlock);
