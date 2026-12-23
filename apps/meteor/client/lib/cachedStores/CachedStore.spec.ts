import { waitFor } from '@testing-library/react';

import { NOTIFICATION_ATTACHMENT_COLOR } from '../../../lib/constants';
import { STORAGE_KEYS } from '../sdk/storage';
import { PrivateCachedStore } from './CachedStore';
import { createDocumentMapStore } from './DocumentMapStore';

const mockCall = jest.fn();
const mockGetItem = jest.fn();
const mockSetItem = jest.fn();
const mockRemoveItem = jest.fn();

jest.mock('localforage', () => ({
	config: jest.fn(),
	getItem: (...args: unknown[]) => mockGetItem(...args),
	setItem: (...args: unknown[]) => mockSetItem(...args),
	removeItem: (...args: unknown[]) => mockRemoveItem(...args),
}));

jest.mock('../SDKClient', () => ({
	sdk: {
		call: (...args: unknown[]) => mockCall(...args),
		stream: jest.fn(() => ({ stop: jest.fn() })),
	},
}));

jest.mock('../sdk/ddpSdk', () => ({
	getDdpSdk: () => ({
		connection: { status: 'connected', on: jest.fn(() => () => undefined) },
		account: { onLogin: jest.fn(() => () => undefined), onLogout: jest.fn(() => () => undefined) },
	}),
}));

type TestRecord = { _id: string; rid: string; _updatedAt: Date; lastMessage?: Record<string, unknown> };

class TestCachedStore extends PrivateCachedStore<TestRecord> {
	constructor() {
		super({ name: 'subscriptions', eventType: 'notify-user', store: createDocumentMapStore<TestRecord>() });
		createdStores.push(this);
	}

	clear() {
		return this.clearCache();
	}
}

// A save from a previous test must not affect the next test.
const createdStores: TestCachedStore[] = [];
const cancelPendingSaves = () => {
	for (const cachedStore of createdStores.splice(0)) {
		(cachedStore as unknown as { save: { cancel(): void } }).save.cancel();
	}
};

const recordsOf = (cachedStore: TestCachedStore) => Array.from(cachedStore.store.getState().records.values());

describe('CachedStore', () => {
	const stale = { _id: 'sub-old', rid: 'GENERAL', _updatedAt: new Date(1) };
	const fresh = { _id: 'sub-new', rid: 'GENERAL', _updatedAt: new Date(2) };

	beforeEach(() => {
		mockCall.mockReset();
		mockGetItem.mockReset().mockResolvedValue(null);
		mockSetItem.mockReset().mockResolvedValue(undefined);
		mockRemoveItem.mockReset().mockResolvedValue(undefined);
		localStorage.clear();
	});

	afterEach(async () => {
		const stores = [...createdStores];
		cancelPendingSaves();
		await Promise.all(stores.map((store) => store.clear()));
		jest.requireMock('../SDKClient').sdk.stream.mockReset().mockReturnValue({ stop: jest.fn() });
	});

	it('drops records left in memory by a previous session when loading from the server after a cache miss', async () => {
		const cachedStore = new TestCachedStore();
		cachedStore.store.getState().store(stale);
		mockCall.mockResolvedValue([fresh]);

		await cachedStore.init();

		expect(recordsOf(cachedStore)).toEqual([fresh]);
	});

	it('drops them when the cache belongs to a previous session, which is what a deleted user leaves behind', async () => {
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token-of-the-current-session');
		mockGetItem.mockResolvedValue({
			// Above the store's own version, so the token is what decides this case.
			version: Number.MAX_SAFE_INTEGER,
			token: 'token-of-the-deleted-user',
			records: [stale],
			updatedAt: new Date(),
		});
		mockCall.mockResolvedValue([fresh]);
		const cachedStore = new TestCachedStore();
		cachedStore.store.getState().store(stale);

		await cachedStore.init();

		expect(recordsOf(cachedStore)).toEqual([fresh]);
	});

	it('keeps the records it has while the load is in flight, so the UI is never blanked waiting on the response', async () => {
		const cachedStore = new TestCachedStore();
		cachedStore.store.getState().store(stale);
		let respond: (records: TestRecord[]) => void = () => undefined;
		mockCall.mockReturnValue(
			new Promise<TestRecord[]>((resolve) => {
				respond = resolve;
			}),
		);

		const initialization = cachedStore.init();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(recordsOf(cachedStore)).toEqual([stale]);

		respond([fresh]);
		await initialization;

		expect(recordsOf(cachedStore)).toEqual([fresh]);
	});

	it('leaves nothing on disk when a logout happens while the load from the server is pending', async () => {
		let answer: (records: TestRecord[]) => void = () => undefined;
		mockCall.mockReturnValue(
			new Promise<TestRecord[]>((resolve) => {
				answer = resolve;
			}),
		);
		const cachedStore = new TestCachedStore();

		const initializing = cachedStore.init();
		await waitFor(() => expect(mockCall).toHaveBeenCalledTimes(1));
		await cachedStore.clear();
		answer([fresh]);
		await initializing;
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(recordsOf(cachedStore)).toEqual([]);
		expect(mockSetItem).not.toHaveBeenCalled();
		expect(mockRemoveItem).toHaveBeenCalledTimes(1);
	});

	it('drops the sync that a logout interrupted, and does not start another one', async () => {
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
		mockGetItem.mockResolvedValue({ version: Number.MAX_SAFE_INTEGER, token: 'token', records: [stale], updatedAt: new Date() });
		let answer: (changes: { update: TestRecord[]; remove: [] }) => void = () => undefined;
		mockCall.mockReturnValue(
			new Promise((resolve) => {
				answer = resolve;
			}),
		);
		const cachedStore = new TestCachedStore();

		await cachedStore.init();
		await waitFor(() => expect(mockCall).toHaveBeenCalledTimes(1));
		await cachedStore.clear();
		answer({ update: [fresh], remove: [] });
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(recordsOf(cachedStore)).toEqual([]);
		expect(mockSetItem).not.toHaveBeenCalled();
		expect(mockCall).toHaveBeenCalledTimes(1);
	});

	it('loads the new session, ready and with one listener, when a logout and a login happen during the first init', async () => {
		const { sdk } = jest.requireMock('../SDKClient');
		sdk.stream.mockClear();
		let answerFirst: (records: TestRecord[]) => void = () => undefined;
		mockCall
			.mockReturnValueOnce(
				new Promise<TestRecord[]>((resolve) => {
					answerFirst = resolve;
				}),
			)
			.mockResolvedValueOnce([fresh]);
		const cachedStore = new TestCachedStore();

		const first = cachedStore.init();
		await waitFor(() => expect(mockCall).toHaveBeenCalledTimes(1));
		await cachedStore.clear();
		const second = cachedStore.init();
		answerFirst([stale]);
		await Promise.all([first, second]);

		expect(recordsOf(cachedStore)).toEqual([fresh]);
		expect(cachedStore.useReady.getState()).toBe(true);
		expect(sdk.stream).toHaveBeenCalledTimes(1);
		await cachedStore.release();
		expect(cachedStore.useReady.getState()).toBe(false);
	});

	it('gives a sync removal to handleSyncEvent as the stored record, because the server sends only its _id and _deletedAt', async () => {
		const removals: TestRecord[] = [];
		class ListeningCachedStore extends TestCachedStore {
			protected override handleSyncEvent(action: 'removed' | 'changed', record: TestRecord) {
				if (action === 'removed') removals.push(record);
			}
		}
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
		mockGetItem.mockResolvedValue({ version: Number.MAX_SAFE_INTEGER, token: 'token', records: [stale], updatedAt: new Date() });
		mockCall.mockResolvedValue({ update: [], remove: [{ _id: stale._id, _deletedAt: new Date() }] });
		const cachedStore = new ListeningCachedStore();

		await cachedStore.init();
		await new Promise((resolve) => setTimeout(resolve, 50));

		expect(removals).toEqual([stale]);
		expect(recordsOf(cachedStore)).toEqual([]);
	});

	it('does not release the new session when the release of the old one waited for the first init', async () => {
		const { sdk } = jest.requireMock('../SDKClient');
		const stop = jest.fn();
		sdk.stream.mockClear().mockReturnValue({ stop });
		let answerFirst: (records: TestRecord[]) => void = () => undefined;
		mockCall
			.mockReturnValueOnce(
				new Promise<TestRecord[]>((resolve) => {
					answerFirst = resolve;
				}),
			)
			.mockResolvedValueOnce([fresh]);
		const cachedStore = new TestCachedStore();

		const first = cachedStore.init();
		await waitFor(() => expect(mockCall).toHaveBeenCalledTimes(1));
		await cachedStore.clear();
		const releasing = cachedStore.release();
		await cachedStore.init();
		answerFirst([stale]);
		await Promise.all([first, releasing]);

		expect(recordsOf(cachedStore)).toEqual([fresh]);
		expect(cachedStore.useReady.getState()).toBe(true);
		expect(stop).not.toHaveBeenCalled();
	});

	it('does not load from the server for a session that ended while it read the cache', async () => {
		let finishRead: (data: null) => void = () => undefined;
		mockGetItem.mockReturnValue(
			new Promise((resolve) => {
				finishRead = resolve;
			}),
		);
		const cachedStore = new TestCachedStore();

		const initializing = cachedStore.init();
		const clearing = cachedStore.clear();
		finishRead(null);
		await Promise.all([initializing, clearing]);

		expect(mockCall).not.toHaveBeenCalled();
	});

	it('stops the listener of the first init when a logout and a login happen while it restores drafts', async () => {
		const { sdk } = jest.requireMock('../SDKClient');
		const stopFirst = jest.fn();
		const stopSecond = jest.fn();
		sdk.stream.mockReset().mockReturnValueOnce({ stop: stopFirst }).mockReturnValueOnce({ stop: stopSecond });
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
		mockGetItem.mockResolvedValue({
			version: Number.MAX_SAFE_INTEGER,
			token: 'token',
			updatedAt: new Date(),
			records: [{ ...fresh, encrypted: true, hadDraft: true }],
		});
		mockCall.mockResolvedValue({ update: [], remove: [] });
		let finishFetch: () => void = () => undefined;
		const fetching = new Promise<void>((resolve) => {
			finishFetch = resolve;
		});
		const cachedStore = new (class extends TestCachedStore {
			protected override async restoreOmittedDrafts() {
				await fetching;
			}
		})();

		const first = cachedStore.init();
		await waitFor(() => expect(sdk.stream).toHaveBeenCalledTimes(1));
		await cachedStore.clear();
		const second = cachedStore.init();
		await waitFor(() => expect(sdk.stream).toHaveBeenCalledTimes(2));
		finishFetch();
		await Promise.all([first, second]);

		expect(stopFirst).toHaveBeenCalledTimes(1);
		expect(stopSecond).not.toHaveBeenCalled();
	});

	it('stops the listener when the session ends, even if the next init never attaches one', async () => {
		const { sdk } = jest.requireMock('../SDKClient');
		const stop = jest.fn();
		sdk.stream.mockReset().mockReturnValue({ stop });
		mockCall.mockResolvedValue([fresh]);
		const cachedStore = new TestCachedStore();

		await cachedStore.init();
		await cachedStore.clear();

		expect(stop).toHaveBeenCalledTimes(1);
	});

	it('keeps the records it has when the load fails, instead of blanking the store over a network error', async () => {
		const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
		const cachedStore = new TestCachedStore();
		cachedStore.store.getState().store(stale);
		const error = new Error('offline');
		mockCall.mockRejectedValue(error);

		await cachedStore.init();

		expect(recordsOf(cachedStore)).toEqual([stale]);
		expect(consoleError).toHaveBeenCalledWith(error);
		consoleError.mockRestore();
	});

	describe('end-to-end encrypted last messages', () => {
		const savedRecords = async () => {
			for (let i = 0; i < 40 && mockSetItem.mock.calls.length === 0; i++) {
				await new Promise((resolve) => setTimeout(resolve, 100));
			}
			expect(mockSetItem).toHaveBeenCalled();
			return (mockSetItem.mock.calls.at(-1)?.[1] as { records: TestRecord[] }).records;
		};

		const encryptedContent = { algorithm: 'rc.v2.aes-sha2', kid: 'kid-1', iv: 'iv-1', ciphertext: 'CIPHERTEXT' };

		it('never writes the decrypted text of an encrypted last message to the persistent cache', async () => {
			const cachedStore = new TestCachedStore();
			mockCall.mockResolvedValue([
				{
					...fresh,
					lastMessage: {
						_id: 'msg-1',
						rid: 'GENERAL',
						ts: new Date(3),
						u: { _id: 'user-1', username: 'alice' },
						t: 'e2e',
						e2e: 'done',
						content: encryptedContent,
						msg: 'the okapi plaintext',
						attachments: [{ description: 'okapi attachment' }],
						files: [{ name: 'okapi.png' }],
						file: { name: 'okapi.png' },
					},
				},
			]);

			await cachedStore.init();
			const records = await savedRecords();

			expect(JSON.stringify(records)).not.toContain('okapi');
			expect(records[0].lastMessage).toMatchObject({ _id: 'msg-1', t: 'e2e', e2e: 'pending', content: encryptedContent });
			// The decrypted text stays in memory for the UI.
			expect(recordsOf(cachedStore)[0].lastMessage).toMatchObject({ msg: 'the okapi plaintext', e2e: 'done' });
		});

		it('drops an old-format encrypted last message whose ciphertext the decryption replaced', async () => {
			const cachedStore = new TestCachedStore();
			mockCall.mockResolvedValue([
				{ ...fresh, lastMessage: { _id: 'msg-2', rid: 'GENERAL', t: 'e2e', e2e: 'done', msg: 'the okapi plaintext' } },
			]);

			await cachedStore.init();
			const records = await savedRecords();

			expect(JSON.stringify(records)).not.toContain('okapi');
			expect(records[0].lastMessage).toBeUndefined();
		});

		it('rewrites a cache that an old client left on disk when the store starts, with no login and no server call', async () => {
			const cache = {
				version: 19,
				token: 'token-of-an-old-session',
				updatedAt: new Date(5),
				records: [
					{
						...fresh,
						lastMessage: { _id: 'msg-4', rid: 'GENERAL', t: 'e2e', e2e: 'done', content: encryptedContent, msg: 'the okapi plaintext' },
					},
					{ ...stale, lastMessage: { _id: 'msg-5', rid: 'GENERAL', t: 'e2e', e2e: 'done', msg: 'old format okapi' } },
				],
			};
			mockGetItem.mockResolvedValue(cache);

			new TestCachedStore();
			const records = await savedRecords();

			expect(mockSetItem.mock.calls[0][0]).toBe('subscriptions');
			expect(JSON.stringify(records)).not.toContain('okapi');
			expect(records[0].lastMessage).toMatchObject({ _id: 'msg-4', e2e: 'pending', content: encryptedContent });
			expect(records[1].lastMessage).toBeUndefined();
			expect(mockSetItem.mock.calls[0][1]).toMatchObject({ version: 19, token: 'token-of-an-old-session', updatedAt: new Date(5) });
			expect(mockCall).not.toHaveBeenCalled();
		});

		it('does not write a cache that holds no decrypted text', async () => {
			mockGetItem.mockResolvedValue({
				version: 19,
				token: 't',
				updatedAt: new Date(5),
				records: [{ ...fresh, lastMessage: { _id: 'msg-6', rid: 'GENERAL', t: 'e2e', e2e: 'pending', content: encryptedContent } }],
			});

			new TestCachedStore();
			await new Promise((resolve) => setTimeout(resolve, 200));

			expect(mockSetItem).not.toHaveBeenCalled();
		});

		it.each([['file-1'], [undefined]])(
			'keeps server deletion markers before decryption with fileId %s, but no other attachments',
			async (fileId) => {
				const cachedStore = new TestCachedStore();
				const removedFile = {
					type: 'removed-file',
					color: NOTIFICATION_ATTACHMENT_COLOR,
					text: '_File removed_',
					...(fileId && { fileId }),
				};
				mockCall.mockResolvedValue([
					{
						...fresh,
						lastMessage: {
							_id: 'msg-7',
							rid: 'GENERAL',
							t: 'e2e',
							e2e: 'pending',
							content: encryptedContent,
							attachments: [removedFile, { title: 'okapi.png' }],
						},
					},
				]);

				await cachedStore.init();
				const records = await savedRecords();

				expect(records[0].lastMessage).toMatchObject({ _id: 'msg-7', e2e: 'pending', content: encryptedContent });
				expect(records[0].lastMessage?.attachments).toEqual([removedFile]);
				expect(JSON.stringify(records)).not.toContain('okapi');
			},
		);

		it('keeps the markers of removed files of a decrypted last message with their type and file id only', async () => {
			const cachedStore = new TestCachedStore();
			mockCall.mockResolvedValue([
				{
					...fresh,
					lastMessage: {
						_id: 'msg-8',
						rid: 'GENERAL',
						t: 'e2e',
						e2e: 'done',
						content: encryptedContent,
						attachments: [
							{ type: 'removed-file', color: NOTIFICATION_ATTACHMENT_COLOR, text: 'okapi', fileId: 'aBcDeFgHiJkLmNoPq' },
							{ type: 'removed-file', color: NOTIFICATION_ATTACHMENT_COLOR, text: '_File removed_', fileId: 'okapi' },
							{ title: 'okapi.png' },
						],
					},
				},
			]);

			await cachedStore.init();
			const records = await savedRecords();

			expect(JSON.stringify(records)).not.toContain('okapi');
			expect(records[0].lastMessage?.attachments).toEqual([{ type: 'removed-file', fileId: 'aBcDeFgHiJkLmNoPq' }]);
		});

		it('writes no text of the attachments of a decrypted last message, also of one that looks like a marker of a removed file', async () => {
			const cachedStore = new TestCachedStore();
			mockCall.mockResolvedValue([
				{
					...fresh,
					lastMessage: {
						_id: 'msg-8',
						rid: 'GENERAL',
						t: 'e2e',
						e2e: 'done',
						content: encryptedContent,
						attachments: [
							{ type: 'removed-file', color: NOTIFICATION_ATTACHMENT_COLOR, text: '_File removed_', fileId: 'okapi' },
							{ type: 'removed-file', color: NOTIFICATION_ATTACHMENT_COLOR, text: 'okapi' },
							{ title: 'okapi.png' },
						],
					},
				},
			]);

			await cachedStore.init();
			const records = await savedRecords();

			expect(JSON.stringify(records)).not.toContain('okapi');
			// A marker with no file id stands for every file of the message, and holds no text.
			expect(records[0].lastMessage?.attachments).toEqual([{ type: 'removed-file' }]);
		});

		it('removes the cache on logout only after the startup rewrite, so the rewrite cannot bring the cache back', async () => {
			mockGetItem.mockResolvedValue({
				version: 19,
				token: 't',
				updatedAt: new Date(5),
				records: [{ ...fresh, lastMessage: { _id: 'msg-9', rid: 'GENERAL', t: 'e2e', e2e: 'done', msg: 'old format okapi' } }],
			});
			let finishRewrite: () => void = () => undefined;
			mockSetItem.mockReturnValue(
				new Promise<void>((resolve) => {
					finishRewrite = resolve;
				}),
			);

			const cachedStore = new TestCachedStore();
			for (let i = 0; i < 20 && mockSetItem.mock.calls.length === 0; i++) {
				await new Promise((resolve) => setTimeout(resolve, 0));
			}
			expect(mockSetItem).toHaveBeenCalledTimes(1);

			const clearing = cachedStore.clear();
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(mockRemoveItem).not.toHaveBeenCalled();

			finishRewrite();
			await clearing;
			expect(mockRemoveItem).toHaveBeenCalledWith('subscriptions');
		});

		it('drops a pending save on logout, and removes the cache only after the save that already runs', async () => {
			jest.useFakeTimers();
			try {
				const cachedStore = new TestCachedStore();
				const { save } = cachedStore as unknown as { save: () => Promise<void> };
				cachedStore.store.getState().store(fresh);
				let finishSave: () => void = () => undefined;
				mockSetItem.mockReturnValueOnce(
					new Promise<void>((resolve) => {
						finishSave = resolve;
					}),
				);

				void save();
				await jest.advanceTimersByTimeAsync(1000);
				expect(mockSetItem).toHaveBeenCalledTimes(1);
				void save();

				const clearing = cachedStore.clear();
				await jest.advanceTimersByTimeAsync(0);
				expect(mockRemoveItem).not.toHaveBeenCalled();

				finishSave();
				await clearing;
				expect(mockRemoveItem).toHaveBeenCalledWith('subscriptions');

				await jest.advanceTimersByTimeAsync(2000);
				expect(mockSetItem).toHaveBeenCalledTimes(1);
				expect(recordsOf(cachedStore)).toEqual([]);
			} finally {
				jest.useRealTimers();
			}
		});

		it('keeps the last message of a room that is not encrypted', async () => {
			const cachedStore = new TestCachedStore();
			const lastMessage = { _id: 'msg-3', rid: 'GENERAL', msg: 'a public okapi' };
			mockCall.mockResolvedValue([{ ...fresh, lastMessage }]);

			await cachedStore.init();
			const records = await savedRecords();

			expect(records[0].lastMessage).toEqual(lastMessage);
		});

		it('never writes the drafts of an encrypted room to the persistent cache, and keeps the drafts of a plain room', async () => {
			const cachedStore = new TestCachedStore();
			const drafts = { draft: 'okapi draft', threadDrafts: { 'thread-1': 'okapi thread draft' } };
			mockCall.mockResolvedValue([
				{ ...fresh, encrypted: true, ...drafts },
				{ ...stale, encrypted: false, ...drafts },
			]);

			await cachedStore.init();
			const records = await savedRecords();

			expect(records[0]).not.toHaveProperty('draft');
			expect(records[0]).not.toHaveProperty('threadDrafts');
			expect(records[0]).toHaveProperty('hadDraft', true);
			expect(records[1]).toMatchObject(drafts);
			expect(records[1]).not.toHaveProperty('hadDraft');
			// The drafts stay in memory for the composer.
			expect(recordsOf(cachedStore)[0]).toMatchObject(drafts);
		});

		it('treats a room whose encryption is not known yet as encrypted, so its draft never reaches the disk', async () => {
			const cachedStore = new TestCachedStore();
			mockCall.mockResolvedValue([{ ...fresh, draft: 'okapi draft' }]);

			await cachedStore.init();
			const records = await savedRecords();

			expect(JSON.stringify(records)).not.toContain('okapi');
			expect(records[0]).toHaveProperty('hadDraft', true);
			expect(recordsOf(cachedStore)[0]).toHaveProperty('draft', 'okapi draft');
		});

		it('removes the drafts of an encrypted room from a cache that an old client left on disk', async () => {
			mockGetItem.mockResolvedValue({
				version: 19,
				token: 't',
				updatedAt: new Date(5),
				records: [
					{ ...fresh, encrypted: true, draft: 'okapi draft' },
					{ ...stale, encrypted: true, threadDrafts: { 'thread-1': 'okapi thread draft' } },
				],
			});

			new TestCachedStore();
			const records = await savedRecords();

			expect(JSON.stringify(records)).not.toContain('okapi');
			expect(records).toEqual([
				{ ...fresh, encrypted: true, hadDraft: true },
				{ ...stale, encrypted: true, hadDraft: true },
			]);
		});

		it('syncs only the changes after a restart when the cache left out the draft of an encrypted room, and restores only the drafts it left out', async () => {
			const restored: TestRecord[][] = [];
			localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
			mockGetItem.mockResolvedValue({
				version: Number.MAX_SAFE_INTEGER,
				token: 'token',
				updatedAt: new Date(),
				records: [{ ...fresh, encrypted: true, hadDraft: true }, stale],
			});
			mockCall.mockResolvedValue({ update: [], remove: [] });
			const cachedStore = new (class extends TestCachedStore {
				protected override async restoreOmittedDrafts(records: TestRecord[]) {
					restored.push(records);
					this.restoreDraft(fresh._id, { draft: 'okapi draft' } as Partial<TestRecord>);
				}
			})();

			await cachedStore.init();
			await new Promise((resolve) => setTimeout(resolve, 50));

			expect(mockCall.mock.calls).toEqual([['subscriptions/get', expect.any(Date)]]);
			expect(restored).toEqual([[{ ...fresh, encrypted: true, hadDraft: true }]]);
			expect(cachedStore.store.getState().get(fresh._id)).toEqual({ ...fresh, encrypted: true, draft: 'okapi draft' });
		});

		it('tries again to restore the drafts that a failed request left out, after the next successful sync', async () => {
			let attempts = 0;
			localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
			mockGetItem.mockResolvedValue({
				version: Number.MAX_SAFE_INTEGER,
				token: 'token',
				updatedAt: new Date(),
				records: [{ ...fresh, encrypted: true, hadDraft: true }],
			});
			mockCall.mockResolvedValue({ update: [], remove: [] });
			const cachedStore = new (class extends TestCachedStore {
				protected override async restoreOmittedDrafts() {
					attempts++;
					if (attempts > 1) {
						this.restoreDraft(fresh._id, { draft: 'okapi draft' } as Partial<TestRecord>);
					}
				}
			})();

			await cachedStore.init();

			await waitFor(() => expect(cachedStore.store.getState().get(fresh._id)).toEqual({ ...fresh, encrypted: true, draft: 'okapi draft' }));
			expect(attempts).toBe(2);
		});

		describe('when the requests for the drafts keep failing and no sync follows', () => {
			const arrangeFailing = () => {
				localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
				mockGetItem.mockResolvedValue({
					version: Number.MAX_SAFE_INTEGER,
					token: 'token',
					updatedAt: new Date(),
					records: [{ ...fresh, encrypted: true, hadDraft: true }],
				});
				mockCall.mockResolvedValue({ update: [], remove: [] });
				const attempts = { count: 0, succeedAt: Infinity };
				const cachedStore = new (class extends TestCachedStore {
					protected override async restoreOmittedDrafts() {
						attempts.count++;
						if (attempts.count >= attempts.succeedAt) {
							this.restoreDraft(fresh._id, { draft: 'okapi draft' } as Partial<TestRecord>);
						}
					}
				})();
				// The sync that follows a cache load would also retry: this case is about the backoff alone.
				(cachedStore as unknown as { trySync(): void }).trySync = () => undefined;
				return { cachedStore, attempts };
			};

			it('retries after 5 s, 30 s and 120 s, then stops and keeps the mark', async () => {
				jest.useFakeTimers();
				try {
					const { cachedStore, attempts } = arrangeFailing();

					await cachedStore.init();
					expect(attempts.count).toBe(1);

					await jest.advanceTimersByTimeAsync(5000);
					expect(attempts.count).toBe(2);
					await jest.advanceTimersByTimeAsync(30000);
					expect(attempts.count).toBe(3);
					await jest.advanceTimersByTimeAsync(120000);
					expect(attempts.count).toBe(4);
					await jest.advanceTimersByTimeAsync(600000);

					expect(attempts.count).toBe(4);
					expect(cachedStore.store.getState().get(fresh._id)).toHaveProperty('hadDraft', true);
				} finally {
					jest.useRealTimers();
				}
			});

			it('stops retrying once a retry restores the draft', async () => {
				jest.useFakeTimers();
				try {
					const { cachedStore, attempts } = arrangeFailing();
					attempts.succeedAt = 2;

					await cachedStore.init();
					await jest.advanceTimersByTimeAsync(5000 + 30000 + 120000);

					expect(attempts.count).toBe(2);
					expect(cachedStore.store.getState().get(fresh._id)).toHaveProperty('draft', 'okapi draft');
				} finally {
					jest.useRealTimers();
				}
			});

			it('cancels the pending retries when the session ends', async () => {
				jest.useFakeTimers();
				try {
					const { cachedStore, attempts } = arrangeFailing();

					await cachedStore.init();
					expect(jest.getTimerCount()).toBeGreaterThan(0);
					await cachedStore.clear();
					expect(jest.getTimerCount()).toBe(0);
					await jest.advanceTimersByTimeAsync(200000);

					expect(attempts.count).toBe(1);
				} finally {
					jest.useRealTimers();
				}
			});
		});

		describe('while the drafts that the cache left out are being fetched', () => {
			const arrange = () => {
				let finishFetch: () => void = () => undefined;
				const fetching = new Promise<void>((resolve) => {
					finishFetch = resolve;
				});
				localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
				mockGetItem.mockResolvedValue({
					version: Number.MAX_SAFE_INTEGER,
					token: 'token',
					updatedAt: new Date(),
					records: [{ ...fresh, encrypted: true, hadDraft: true }],
				});
				mockCall.mockResolvedValue({ update: [], remove: [] });
				const { sdk } = jest.requireMock('../SDKClient');
				sdk.stream.mockClear();
				const cachedStore = new (class extends TestCachedStore {
					protected override async restoreOmittedDrafts() {
						await fetching;
						this.restoreDraft(fresh._id, { draft: 'fetched draft' } as Partial<TestRecord>);
					}
				})();
				return { cachedStore, finishFetch, stream: sdk.stream as jest.Mock };
			};

			it('listens to the stream before the drafts arrive, and is ready only after them', async () => {
				const { cachedStore, finishFetch, stream } = arrange();

				const initializing = cachedStore.init();
				await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
				expect(cachedStore.useReady.getState()).toBe(false);

				finishFetch();
				await initializing;

				expect(cachedStore.useReady.getState()).toBe(true);
				expect(cachedStore.store.getState().get(fresh._id)).toEqual({ ...fresh, encrypted: true, draft: 'fetched draft' });
			});

			it('is ready after a time cap when the request for the drafts never ends, and restores them if it ends later', async () => {
				jest.useFakeTimers();
				try {
					const { cachedStore, finishFetch } = arrange();

					const initializing = cachedStore.init();
					await jest.advanceTimersByTimeAsync(2900);
					expect(cachedStore.useReady.getState()).toBe(false);

					await jest.advanceTimersByTimeAsync(200);
					await initializing;
					expect(cachedStore.useReady.getState()).toBe(true);
					expect(cachedStore.store.getState().get(fresh._id)).toHaveProperty('hadDraft', true);

					finishFetch();
					await jest.advanceTimersByTimeAsync(0);
					expect(cachedStore.store.getState().get(fresh._id)).toEqual({ ...fresh, encrypted: true, draft: 'fetched draft' });
				} finally {
					jest.useRealTimers();
				}
			});

			it('does not overwrite a record that the stream replaced in the meantime', async () => {
				const { cachedStore, finishFetch, stream } = arrange();

				const initializing = cachedStore.init();
				await waitFor(() => expect(stream).toHaveBeenCalledTimes(1));
				const onEvent = stream.mock.calls[0][2] as (action: 'changed', record: TestRecord) => Promise<void>;
				const replaced = { ...fresh, encrypted: true, draft: 'newer draft' };
				await onEvent('changed', replaced as TestRecord);
				finishFetch();
				await initializing;

				expect(cachedStore.store.getState().get(fresh._id)).toEqual(replaced);
			});
		});

		it('syncs only the changes after a restart when the cache left out no draft', async () => {
			localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
			mockGetItem.mockResolvedValue({
				version: Number.MAX_SAFE_INTEGER,
				token: 'token',
				updatedAt: new Date(),
				records: [{ ...fresh, encrypted: true }, stale],
			});
			mockCall.mockResolvedValue({ update: [], remove: [] });
			const cachedStore = new TestCachedStore();

			await cachedStore.init();
			await new Promise((resolve) => setTimeout(resolve, 50));

			expect(mockCall.mock.calls).toEqual([['subscriptions/get', expect.any(Date)]]);
		});
	});

	describe('startup read of the cache', () => {
		const cache = () => ({ version: Number.MAX_SAFE_INTEGER, token: 'token', records: [fresh], updatedAt: new Date() });

		beforeEach(() => {
			localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
			mockCall.mockResolvedValue({ update: [], remove: [] });
		});

		it('reads the cache from the disk once for the startup scrub and the first load', async () => {
			mockGetItem.mockResolvedValue(cache());
			const cachedStore = new TestCachedStore();

			await cachedStore.init();

			expect(mockGetItem).toHaveBeenCalledTimes(1);
			expect(recordsOf(cachedStore)).toEqual([fresh]);
			await cachedStore.release();
		});

		it('reads the disk again after the cache was cleared', async () => {
			mockGetItem.mockResolvedValue(cache());
			const cachedStore = new TestCachedStore();

			await cachedStore.clear();
			mockGetItem.mockResolvedValue(null);
			mockCall.mockResolvedValue([fresh]);
			await cachedStore.init();

			expect(mockGetItem).toHaveBeenCalledTimes(2);
			expect(mockCall.mock.calls).toEqual([['subscriptions/get']]);
			await cachedStore.release();
		});

		it('reads the disk again after a save wrote the cache', async () => {
			mockGetItem.mockResolvedValue(cache());
			const cachedStore = new TestCachedStore();

			await (cachedStore as unknown as { writeCache(): Promise<void> }).writeCache();
			await cachedStore.init();

			expect(mockGetItem).toHaveBeenCalledTimes(2);
			await cachedStore.release();
		});

		it('reads the disk on a second load, because the startup read is used once', async () => {
			mockGetItem.mockResolvedValue(cache());
			const cachedStore = new TestCachedStore();

			await cachedStore.init();
			await cachedStore.release();
			await cachedStore.init();

			expect(mockGetItem).toHaveBeenCalledTimes(2);
			await cachedStore.release();
		});
	});

	it('hands the records restored from the cache to the same hook as the records loaded from the server', async () => {
		const loaded = jest.fn();
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
		mockGetItem.mockResolvedValue({ version: Number.MAX_SAFE_INTEGER, token: 'token', records: [fresh], updatedAt: new Date() });
		mockCall.mockResolvedValue({ update: [], remove: [] });
		const cachedStore = new (class extends TestCachedStore {
			protected override handleLoadedFromServer(records: TestRecord[]) {
				loaded(records);
			}
		})();

		await cachedStore.init();
		await cachedStore.release();

		expect(loaded).toHaveBeenCalledWith([fresh]);
	});
});
