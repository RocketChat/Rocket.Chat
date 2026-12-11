import type { DeviceMenuChoices } from '@rocket.chat/ui-media';
import { useTranslation } from 'react-i18next';

import { useBackgroundEffectSelection } from './BackgroundEffectContext.js';

/** The camera menu's background section: the way to the backgrounds panel; absent where no effect can run. */
export const useBackgroundEffectChoices = (openSettings: () => void): DeviceMenuChoices | undefined => {
	const { t } = useTranslation();
	const { supported } = useBackgroundEffectSelection();

	if (!supported) {
		return undefined;
	}

	return {
		title: t('Background'),
		choices: [{ type: 'action', id: 'settings', name: t('Settings'), onAction: openSettings }],
	};
};
