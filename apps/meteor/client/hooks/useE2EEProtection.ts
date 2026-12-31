import { isE2EEMessage, isE2EEPinnedMessage, type IMessage, type IRoom } from '@rocket.chat/core-typings';
import { useSetting } from '@rocket.chat/ui-contexts';

export type E2EEProtection = 'none' | 'standard';

export const useE2EERoomProtection = (room: IRoom): E2EEProtection => {
	const enabled = useSetting('E2E_Enable', false);

	return enabled && room.encrypted ? 'standard' : 'none';
};

export const getE2EEMessageProtection = (message: IMessage): E2EEProtection =>
	isE2EEMessage(message) || isE2EEPinnedMessage(message) ? 'standard' : 'none';
