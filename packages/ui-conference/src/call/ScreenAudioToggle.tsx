import { IconButton } from '@rocket.chat/fuselage';
import { useTranslation } from 'react-i18next';

import { useCallActions, useCallState } from './context.js';

/** Lets the reader silence the audio of the screen they share. Absent while that share carries no audio. */
const ScreenAudioToggle = () => {
	const { t } = useTranslation();
	const {
		self: { screenAudioMuted },
	} = useCallState();
	const { toggleScreenAudio } = useCallActions();

	if (screenAudioMuted === undefined) {
		return null;
	}

	return (
		<IconButton
			size='small'
			variant='secondary'
			icon={screenAudioMuted ? 'volume-off' : 'volume'}
			pressed={screenAudioMuted}
			aria-pressed={screenAudioMuted}
			aria-label={t('Mute_screen_audio')}
			title={screenAudioMuted ? t('Unmute_screen_audio') : t('Mute_screen_audio')}
			onClick={toggleScreenAudio}
		/>
	);
};

export default ScreenAudioToggle;
