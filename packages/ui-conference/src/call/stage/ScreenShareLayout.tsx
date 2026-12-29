import { Box } from '@rocket.chat/fuselage';
import { useState } from 'react';

import { useScreenShareLabel } from '../hooks/useScreenShareLabel.js';
import type { InkPen } from '../lib/ink.js';
import type { ScreenShare } from '../lib/screenShares.js';
import type { SpotlightOrientation, StageTile } from '../lib/stageTiles.js';
import ScreenAudioToggle from '../ScreenAudioToggle.js';
import ScreenPin from '../ScreenPin.js';
import InkMenu from './InkMenu.js';
import ScreenActions from './ScreenActions.js';
import ScreenShareThumb from './ScreenShareThumb.js';
import ScreenViewer from './ScreenViewer.js';
import { spotlightClasses } from './stageStyles.js';
import StopShareButton from './StopShareButton.js';
import ThumbnailTile from './ThumbnailTile.js';
import ThumbSlot from './ThumbSlot.js';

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
	const [pen, setPen] = useState<InkPen>({ tool: null, color: 'red' });

	return (
		<Box className={classes.container}>
			<ScreenViewer share={featured} pen={featured.isLocal ? pen : undefined} label={label}>
				{({ fullscreen, zoomed }) => (
					<ScreenActions>
						{!fullscreen && !zoomed && featured.isLocal && <InkMenu pen={pen} onPenChange={setPen} />}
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
