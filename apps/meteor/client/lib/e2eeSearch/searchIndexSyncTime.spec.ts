import { clearLocalStorageKeepingSearchIndexSyncTimes, createSearchIndexSyncTimeStore } from './searchIndexSyncTime';

beforeEach(() => {
	window.localStorage.clear();
});

afterEach(() => {
	jest.restoreAllMocks();
});

describe('clearLocalStorageKeepingSearchIndexSyncTimes', () => {
	it('removes the other keys at logout without a clear', () => {
		window.localStorage.setItem('Meteor.loginToken', 'token');
		const clear = jest.spyOn(Storage.prototype, 'clear');
		const removeItem = jest.spyOn(Storage.prototype, 'removeItem');

		clearLocalStorageKeepingSearchIndexSyncTimes();

		expect(clear).not.toHaveBeenCalled();
		expect(removeItem.mock.calls).toEqual([['Meteor.loginToken']]);
	});

	it('does not throw when the local storage cannot be changed', () => {
		window.localStorage.setItem('Meteor.loginToken', 'token');
		jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
			throw new Error('blocked');
		});

		expect(() => clearLocalStorageKeepingSearchIndexSyncTimes()).not.toThrow();
	});

	it('clears the local storage when it cannot be read, and does not throw when the clear fails too', () => {
		createSearchIndexSyncTimeStore('https://chat.example/', () => 'u1').write(1000);
		jest.spyOn(Storage.prototype, 'key').mockImplementation(() => {
			throw new Error('blocked');
		});

		clearLocalStorageKeepingSearchIndexSyncTimes();
		expect(createSearchIndexSyncTimeStore('https://chat.example/', () => 'u1').read()).toBeUndefined();

		jest.spyOn(Storage.prototype, 'clear').mockImplementation(() => {
			throw new Error('blocked');
		});
		expect(() => clearLocalStorageKeepingSearchIndexSyncTimes()).not.toThrow();
	});
});

describe('createSearchIndexSyncTimeStore', () => {
	it('keeps the catch-up time of each user, also across the clear of a logout', () => {
		const u1 = createSearchIndexSyncTimeStore('https://chat.example/', () => 'u1');
		const u2 = createSearchIndexSyncTimeStore('https://chat.example/', () => 'u2');
		u1.write(1000);
		window.localStorage.setItem('other', 'x');

		clearLocalStorageKeepingSearchIndexSyncTimes();

		expect(u1.read()).toBe(1000);
		expect(u2.read()).toBeUndefined();
		expect(window.localStorage.getItem('other')).toBeNull();
	});

	it('keeps the catch-up time of each server apart, also for the same user on servers under the paths of one origin', () => {
		const first = createSearchIndexSyncTimeStore('https://chat.example/a/', () => 'u1');
		const second = createSearchIndexSyncTimeStore('https://chat.example/b/', () => 'u1');
		first.write(1000);

		expect(first.read()).toBe(1000);
		expect(second.read()).toBeUndefined();
	});

	it('keeps the catch-up time of each skipped room per user, also across the clear of a logout', () => {
		const u1 = createSearchIndexSyncTimeStore('https://chat.example/', () => 'u1');
		const u2 = createSearchIndexSyncTimeStore('https://chat.example/', () => 'u2');
		u1.writeRooms({ r1: 1000 });

		clearLocalStorageKeepingSearchIndexSyncTimes();

		expect(u1.readRooms()).toEqual({ r1: 1000 });
		expect(u2.readRooms()).toEqual({});
	});

	it('reads no room time without a user or from a value that is not a map of times', () => {
		const store = createSearchIndexSyncTimeStore('https://chat.example/', () => 'u1');
		for (const value of ['garbage', '[1]', '{"r1":"soon","r2":2000}']) {
			window.localStorage.setItem('E2EESearch_SyncedAt_v2_["https://chat.example/","u1","rooms"]', value);
			expect(store.readRooms()).toEqual(value.includes('r2') ? { r2: 2000 } : {});
		}

		expect(createSearchIndexSyncTimeStore('https://chat.example/', () => undefined).readRooms()).toEqual({});
	});

	it('reads no time without a user or for a value that is not a time', () => {
		window.localStorage.setItem('E2EESearch_SyncedAt_v2_["https://chat.example/","u1"]', 'garbage');

		expect(createSearchIndexSyncTimeStore('https://chat.example/', () => 'u1').read()).toBeUndefined();
		expect(createSearchIndexSyncTimeStore('https://chat.example/', () => undefined).read()).toBeUndefined();
	});
});
