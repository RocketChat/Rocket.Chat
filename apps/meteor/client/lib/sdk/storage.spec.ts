import { STORAGE_KEYS, getStoredItem, setStorageBackend, setStoredItem } from './storage';

const keys = Object.values(STORAGE_KEYS);

it('moves the login keys and every E2EE key when the storage backend changes', () => {
	keys.forEach((key) => setStoredItem(key, `value of ${key}`));

	expect(setStorageBackend('session')).toBe(true);

	expect(keys.map(getStoredItem)).toEqual(keys.map((key) => `value of ${key}`));
	expect(localStorage).toHaveLength(0);
});
