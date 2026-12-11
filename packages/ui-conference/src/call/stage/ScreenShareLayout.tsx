import { Box } from '@rocket.chat/fuselage';

import ScreenActions from './ScreenActions.js';
import ScreenShareThumb from './ScreenShareThumb.js';
import ScreenViewer from './ScreenViewer.js';
import StopShareButton from './StopShareButton.js';
import ThumbSlot from './ThumbSlot.js';
import ThumbnailTile from './ThumbnailTile.js';
import { spotlightClasses } from './stageStyles.js';
import ScreenAudioToggle from '../ScreenAudioToggle.js';
import ScreenPin from '../ScreenPin.js';
import { useScreenShareLabel } from '../hooks/useScreenShareLabel.js';
import type { ScreenShare } from '../lib/screenShares.js';
import type { SpotlightOrientation, StageTile } from '../lib/stageTiles.js';

export type ScreenShareLayoutProps = {
	featured: ScreenShare;
	others: ScreenShare[];
	tiles: StageTile[];
	orientation: SpotlightOrientation;
	onStopLocalScreenShare?: () => void;
};

/** A shared screen on the stage, with the other shares and everyone's tile beside or under it. */
const ScreenShareLayout = ({ featured, others, tiles, orientation, onStopLocalScreenShare }: ScreenShareLayoutProps) => {
	const classes = spotlightClasses(orientation);
	const label = useScreenShareLabel(featured);

	return (
		<Box className={classes.container}>
			<ScreenViewer stream={featured.stream} label={label}>
				{({ fullscreen }) => (
					<ScreenActions>
						{!fullscreen && <ScreenPin share={featured} />}
						{featured.isLocal && <ScreenAudioToggle />}
						{featured.isLocal && onStopLocalScreenShare && <StopShareButton onStop={onStopLocalScreenShare} />}
					</ScreenActions>
				)}
			</ScreenViewer>
			<Box className={classes.thumbs}>
				{others.map((share) => (
					<ThumbSlot key={`screen-${share.id}`} orientation={orientation} screen>
						<ScreenShareThumb share={share} />
					</ThumbSlot>
				))}
				{tiles.map((t) => (
					<ThumbSlot key={t.id} orientation={orientation}>
						<ThumbnailTile tile={t} />
					</ThumbSlot>
				))}
			</Box>
		</Box>
	);
};

export default ScreenShareLayout;
