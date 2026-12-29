import { isE2EEMessage, isE2EEPinnedMessage, type IMessage, type IRoom } from '@rocket.chat/core-typings';
import { getContentProtection, getRoomKeyProtection, type E2EEProtection } from '@rocket.chat/ddp-client/e2ee';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import { useSetting, useUserSubscription } from '@rocket.chat/ui-contexts';

export const protectionLabels = {
	'standard': 'Encrypted',
	'post-quantum': 'Encrypted_post_quantum_secure',
} as const satisfies Record<Exclude<E2EEProtection, 'none'>, TranslationKey>;

export const useE2EERoomProtection = (room: IRoom): E2EEProtection => {
	const enabled = useSetting('E2E_Enable', false);
	const roomKey = useUserSubscription(room._id)?.E2EKey;

	return enabled && room.encrypted ? getRoomKeyProtection(roomKey) : 'none';
};

export const getE2EEMessageProtection = (message: IMessage, roomKey?: string): E2EEProtection => {
	if (isE2EEPinnedMessage(message)) {
		return getContentProtection(message.attachments?.[0]?.content, roomKey);
	}

	return isE2EEMessage(message) ? getContentProtection(message.content, roomKey) : 'none';
};
