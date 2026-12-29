import { connectMatrixStorage } from '@rocket.chat/e2ee-matrix/storage';

import { getLiveLoginToken, getStoredItem, removeStoredItem, setStoredItem, STORAGE_KEYS, subscribeStoredItem } from '../sdk/storage';

connectMatrixStorage({
	keys: STORAGE_KEYS,
	get: (key) => getStoredItem(STORAGE_KEYS[key]),
	set: (key, value) => setStoredItem(STORAGE_KEYS[key], value),
	remove: (key) => removeStoredItem(STORAGE_KEYS[key]),
	getLiveLoginToken,
	subscribe: subscribeStoredItem,
});
