import { useTranslation } from 'react-i18next';

import { useCallState } from '../call/context.js';
import TilePicture from '../call/tile/TilePicture.js';

/** The participant's own camera in the call, as others receive it, mirrored. */
const SelfPreview = () => {
	const { t } = useTranslation();
	const { self } = useCallState();

	return (
		<TilePicture
			displayName={self.displayName}
			avatarUrl={self.avatarUrl}
			cameraStream={self.cameraStream ?? null}
			avatarSize='x48'
			mirrored
			status={self.cameraStarting ? t('Starting_background_effect') : undefined}
		/>
	);
};

export default SelfPreview;
