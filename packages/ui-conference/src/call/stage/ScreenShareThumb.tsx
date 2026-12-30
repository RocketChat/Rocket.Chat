import { Box } from '@rocket.chat/fuselage';

import { useScreenShareLabel } from '../hooks/useScreenShareLabel.js';
import type { ScreenShare } from '../lib/screenShares.js';
import ScreenAudioToggle from '../ScreenAudioToggle.js';
import ScreenPin from '../ScreenPin.js';
import ScreenActions from './ScreenActions.js';
import ScreenPicture from './ScreenPicture.js';
import { ownBadgeStyles, screenThumbStyles } from './stageStyles.js';

export type ScreenShareThumbProps = {
	share: ScreenShare;
};

/** A screen shared while it is not on the stage, offering, on hover or focus, to pin it there. */
const ScreenShareThumb = ({ share }: ScreenShareThumbProps) => {
	const label = useScreenShareLabel(share);

	return (
		<Box className={screenThumbStyles}>
			<ScreenPicture share={share} />
			<Box className={ownBadgeStyles} fontScale='c1'>
				{label}
			</Box>
			<ScreenActions compact className='rcx-screen-thumb-overlay'>
				<ScreenPin share={share} />
				{share.isLocal && <ScreenAudioToggle />}
			</ScreenActions>
		</Box>
	);
};

export default ScreenShareThumb;
