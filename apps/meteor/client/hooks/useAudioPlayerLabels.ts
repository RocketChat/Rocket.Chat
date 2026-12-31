import type { AudioPlayerControls } from '@rocket.chat/fuselage';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';

/** The translated labels of Fuselage's `AudioPlayer` and `AudioPlayerControls`, which are in English on their own. */
export const useAudioPlayerLabels = () => {
	const { t } = useTranslation();

	return {
		playLabel: t('Play'),
		pauseLabel: t('Pause'),
		loadingLabel: t('Loading'),
		errorLabel: t('Audio_could_not_be_loaded'),
		retryLabel: t('Retry'),
		audioPlaybackRangeLabel: t('Audio_playback_position'),
		changePlaybackSpeedLabel: t('Playback_speed'),
	} satisfies Partial<ComponentProps<typeof AudioPlayerControls>>;
};
