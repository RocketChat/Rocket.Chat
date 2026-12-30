import type { DeviceMenuChoices } from '@rocket.chat/ui-media';
import { useTranslation } from 'react-i18next';

import { usePushToTalkPreference } from '../hooks/useCallDevicesInitialState.js';

/** The microphone menu's push to talk section. */
export const usePushToTalkChoices = (): DeviceMenuChoices => {
	const { t } = useTranslation();
	const { pushToTalk, setPushToTalk } = usePushToTalkPreference();

	return {
		title: t('Push_to_talk'),
		choices: [
			{ type: 'choice', id: 'off', name: t('Off'), selected: !pushToTalk, onSelect: () => setPushToTalk(false) },
			{
				type: 'choice',
				id: 'on',
				name: t('On'),
				note: t('Push_to_talk_hold_space'),
				selected: pushToTalk,
				onSelect: () => setPushToTalk(true),
			},
		],
	};
};
