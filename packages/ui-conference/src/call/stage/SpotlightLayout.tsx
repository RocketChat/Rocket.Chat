import { Box } from '@rocket.chat/fuselage';

import type { StageTile } from '../lib/stageTiles.js';
import MainTile from './MainTile.js';
import { mainStreamStyles, spotlightSelfPipStyles } from './stageStyles.js';
import ThumbnailTile from './ThumbnailTile.js';

export type SpotlightLayoutProps = {
	featured: StageTile;
	self: StageTile | undefined;
};

/** The speaker fills the stage, and the reader's own view floats in the corner. */
const SpotlightLayout = ({ featured, self }: SpotlightLayoutProps) => (
	<Box display='flex' width='full' height='full' position='relative'>
		<Box className={mainStreamStyles}>
			<MainTile tile={featured} />
		</Box>
		{self && self.id !== featured.id && (
			<Box className={spotlightSelfPipStyles}>
				<ThumbnailTile tile={self} />
			</Box>
		)}
	</Box>
);

export default SpotlightLayout;
