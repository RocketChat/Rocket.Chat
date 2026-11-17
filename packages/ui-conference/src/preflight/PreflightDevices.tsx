import { Box } from '@rocket.chat/fuselage';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import PreflightDeviceMenu from './PreflightDeviceMenu.js';
import { usePreviewMedia } from './PreviewMediaContext.js';
import BackgroundEffectsModal from '../backgrounds/BackgroundEffectsModal.js';
import { useBackgroundEffectChoices } from '../devices/useBackgroundEffectChoices.js';
import { useNoiseSuppressionChoices } from '../devices/useNoiseSuppressionChoices.js';
import { useVideoQualityChoices } from '../devices/useVideoQualityChoices.js';

/** The devices to arrive on, one menu per kind the provider can be told about. */
const PreflightDevices = () => {
	const { t } = useTranslation();
	const { capabilities } = usePreviewMedia();
	const videoQuality = useVideoQualityChoices();
	const noiseSuppression = useNoiseSuppressionChoices();
	const [backgroundsOpen, setBackgroundsOpen] = useState(false);
	const background = useBackgroundEffectChoices(() => setBackgroundsOpen(true));

	return (
		<Box
			display='grid'
			width='100%'
			alignItems='center'
			marginBlockStart={12}
			paddingInline={20}
			gap={8}
			// `auto-fit` is what makes them wrap: three columns while there is room, one per row on a phone, where
			// forcing three cut every device name down to nothing.
			style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}
		>
			{capabilities.mic && <PreflightDeviceMenu kind='audioinput' label={t('Microphone')} choices={[noiseSuppression]} />}
			<PreflightDeviceMenu kind='audiooutput' label={t('Speaker')} />
			{capabilities.cam && (
				<PreflightDeviceMenu kind='videoinput' label={t('Camera')} choices={background ? [background, videoQuality] : [videoQuality]} />
			)}
			{backgroundsOpen && <BackgroundEffectsModal onClose={() => setBackgroundsOpen(false)} />}
		</Box>
	);
};

export default PreflightDevices;
