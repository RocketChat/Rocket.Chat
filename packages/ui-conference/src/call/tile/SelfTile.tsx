import { memo } from 'react';
import { useTranslation } from 'react-i18next';

import type { TileFrameProps } from './TileFrame.js';
import TileFrame from './TileFrame.js';
import TilePicture from './TilePicture.js';
import { TILE_RING_WIDTH } from '../lib/speakingRing.js';
import type { TileParticipant } from '../lib/stageTiles.js';

export type SelfTileProps = TileParticipant & Pick<TileFrameProps, 'sendHeight' | 'participantId'> & { cameraStarting?: boolean };

/** The reader's own view, at the size of a grid cell or the stage: mirrored, and saying what it sends. */
const SelfTile = ({
	displayName,
	avatarUrl,
	muted,
	held,
	cameraStream,
	audioStream,
	handPosition,
	reaction,
	sendHeight,
	participantId,
	cameraStarting,
}: SelfTileProps) => {
	const { t } = useTranslation();

	return (
		<TileFrame
			displayName={displayName}
			muted={muted}
			held={held}
			audioStream={audioStream}
			handPosition={handPosition}
			reaction={reaction}
			participantId={participantId}
			ringWidth={TILE_RING_WIDTH}
			sendHeight={sendHeight}
		>
			<TilePicture
				displayName={displayName}
				avatarUrl={avatarUrl}
				cameraStream={cameraStream}
				avatarSize='x48'
				mirrored
				status={cameraStarting ? t('Starting_background_effect') : undefined}
			/>
		</TileFrame>
	);
};

export default memo(SelfTile);
