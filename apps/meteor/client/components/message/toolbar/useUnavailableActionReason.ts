import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useTranslation } from 'react-i18next';

import { getE2EEMessageProtection, type E2EEProtection } from '../../../hooks/useE2EEProtection';

const actionLabels = {
	'apps': 'Apps',
	'copy-link': 'Copy_link',
	'forward': 'Forward_message',
	'reply-in-dm': 'Reply_in_direct_message',
} as const satisfies Record<string, TranslationKey>;

type RestrictedAction = keyof typeof actionLabels;

const unavailableByProtection: Record<E2EEProtection, readonly RestrictedAction[]> = {
	none: [],
	standard: ['apps', 'copy-link', 'forward', 'reply-in-dm'],
};

const unavailableInABACRooms: readonly RestrictedAction[] = ['copy-link', 'forward', 'reply-in-dm'];

/** The translated reason why the message does not offer the action, or `undefined` when it does. */
export const useUnavailableActionReason = (
	action: RestrictedAction,
	message: IMessage,
	room?: Pick<IRoom, 'abacAttributes'>,
): string | undefined => {
	const { t } = useTranslation();
	const protection = getE2EEMessageProtection(message);

	if (unavailableByProtection[protection].includes(action)) {
		return t('Action_not_available_encrypted_content', { action: t(actionLabels[action]) });
	}

	if (room?.abacAttributes && unavailableInABACRooms.includes(action)) {
		return t('Not_available_for_ABAC_enabled_rooms');
	}

	return undefined;
};
