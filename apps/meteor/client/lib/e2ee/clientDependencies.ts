import type { IE2EEMessage } from '@rocket.chat/core-typings';
import { Rsa, Xwing, type E2EDependencies } from '@rocket.chat/ddp-client/e2ee';

import { RoomSettingsEnum } from '../../../definition/IRoomTypeConfig';
import { t } from '../../../lib/i18n';
import { Messages, Rooms, Subscriptions } from '../../stores';
import { roomCoordinator } from '../rooms/roomCoordinator';
import { STORAGE_KEYS, getStoredItem, removeStoredItem, setStoredItem } from '../sdk/storage';
import { sdk } from '../SDKClient';
import { settings } from '../settings';
import { createLogger } from './logger';
import { resolveQuotes } from './resolveQuotes';

const storageKeys = {
	publicKey: STORAGE_KEYS.E2EE_PUBLIC_KEY,
	privateKey: STORAGE_KEYS.E2EE_PRIVATE_KEY,
	randomPassword: STORAGE_KEYS.E2EE_RANDOM_PASSWORD,
	keys: STORAGE_KEYS.E2EE_KEYS,
} as const;

export const clientDependencies: E2EDependencies = {
	rest: sdk.rest,
	storage: {
		get: async (key) => getStoredItem(storageKeys[key]),
		set: async (key, value) => setStoredItem(storageKeys[key], value),
		remove: async (key) => removeStoredItem(storageKeys[key]),
	},
	records: {
		getRoom: (rid) => Rooms.state.get(rid),
		filterRooms: (predicate) => Rooms.state.filter(predicate),
		onRoomsChange: (callback) => Rooms.useStore.subscribe(callback),
		getSubscription: (rid) => Subscriptions.state.find((record) => record.rid === rid),
		filterSubscriptions: (predicate) => Subscriptions.state.filter(predicate),
		onSubscriptionsChange: (callback) => Subscriptions.useStore.subscribe(callback),
		updateLastMessage: (rid, update) =>
			Subscriptions.state.update(
				(record) => record.rid === rid,
				(record) => {
					const lastMessage = record.lastMessage && update(record.lastMessage);
					return lastMessage === record.lastMessage ? record : { ...record, lastMessage };
				},
			),
		decryptPendingMessages: (rid, decrypt) =>
			Messages.state.updateAsync(
				(record) => record.rid === rid && record.t === 'e2e' && record.e2e === 'pending',
				(record) => decrypt(record as IE2EEMessage),
			),
	},
	supportsRoomType: (type) => roomCoordinator.getRoomDirectives(type).allowRoomSettingChange({}, RoomSettingsEnum.E2E),
	describeFailure: (failure) => (failure === 'wrong-key' ? t('E2E_Key_Error') : t('E2E_indecipherable')),
	resolveQuotes,
	getRoomKeyType: () => (settings.peek<boolean>('E2E_Enable_Post_Quantum') ? Xwing.KEY_TYPE : Rsa.KEY_TYPE),
	createLogger,
};
