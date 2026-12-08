import type { E2EESearchSettings, ISearchIndexBackend } from '@rocket.chat/desktop-api';
import { waitFor } from '@testing-library/react';

import { generate } from './crypto/rsa';
import {
	e2e,
	e2eSearchIndexNamespace,
	e2eSearchIndexRuntime,
	e2eSearchIndexSession,
	e2eSearchIndexSettings,
	e2eSearchIndexWriter,
	startIndexingSearchRoom,
} from './rocketchat.e2e';
import { E2ERoom } from './rocketchat.e2e.room';
import { SubscriptionsCachedStore } from '../../cachedStores/SubscriptionsCachedStore';
import { Rooms, Subscriptions } from '../../stores';
import { sdk } from '../SDKClient';
import { roomMessageDeletes } from '../e2eeSearch/roomMessageDeletes';
import { deriveSearchIndexWrapKey } from '../e2eeSearch/searchIndexSession';
import { createSearchIndexSyncTimeStore } from '../e2eeSearch/searchIndexSyncTime';
import { settings } from '../settings';

jest.mock('@rocket.chat/ui-client', () => ({
	...jest.requireActual('@rocket.chat/ui-client'),
	imperativeModal: { open: jest.fn(), close: jest.fn() },
}));

jest.mock('../../../client/lib/getUserAvatarURL', () => ({
	getUserAvatarURL: jest.fn(),
}));

jest.mock('../../../lib/i18n', () => ({
	t: (key: string) => key,
}));

jest.mock('../toast', () => ({
	dispatchToastMessage: jest.fn(),
}));

jest.mock('../banners', () => ({
	closeById: jest.fn(),
	open: jest.fn(),
}));

const methods = [
	'open',
	'upsert',
	'remove',
	'removeRoom',
	'listRooms',
	'search',
	'getRoomState',
	'setRoomState',
	'stats',
	'wipe',
	'getSettings',
	'onSettingsChange',
	'indexRoom',
	'setRoomNames',
	'openSettings',
] as const;

const settingsOf = (rooms: string[], enabled = true): E2EESearchSettings => ({
	enabled,
	rooms,
	backfillMonths: 12,
	maxMessagesPerRoom: 0,
	pageSize: 100,
	pauseSeconds: 12,
	backoffMinSeconds: 10,
	backoffMaxSeconds: 600,
});

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

const deferred = <T>() => {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
};

describe('E2E client and the local search index', () => {
	let bridge: jest.Mocked<Required<ISearchIndexBackend>>;
	let userSettings: Record<string, E2EESearchSettings>;
	let changeSettings: (settings: E2EESearchSettings) => void;

	/** E2EE becomes ready, and the settings and the index of the user load. */
	const becomeReady = async () => {
		e2e.setState('READY');
		await e2eSearchIndexSettings.whenLoaded();
		await e2eSearchIndexSession.whenSettled();
	};

	beforeEach(() => {
		window.localStorage.clear();
		// The device indexes only the rooms that the user chose. r2 stays out, as a room that the user did not choose.
		userSettings = { u1: settingsOf(['r1']), u3: settingsOf(['r1']) };
		Subscriptions.state.replaceAll([{ _id: 's1', rid: 'r1', u: { _id: 'u1' } } as never]);
		bridge = Object.fromEntries(methods.map((method) => [method, jest.fn(async () => undefined)])) as unknown as jest.Mocked<
			Required<ISearchIndexBackend>
		>;
		bridge.open.mockResolvedValue({ schemaVersion: 1 });
		bridge.getSettings.mockImplementation(async (userId) => userSettings[userId] ?? settingsOf([], false));
		bridge.onSettingsChange.mockImplementation((listener) => {
			changeSettings = listener;
			return () => undefined;
		});
		bridge.indexRoom.mockImplementation(async (rid) => {
			userSettings.u1 = { ...userSettings.u1, rooms: [...userSettings.u1.rooms, rid] };
			changeSettings(userSettings.u1);
			return userSettings.u1;
		});
		(window as { RocketChatDesktop?: unknown }).RocketChatDesktop = { e2eeSearch: bridge };
		jest.spyOn(e2e, 'onE2EEReady').mockResolvedValue(undefined);
	});

	afterEach(() => {
		e2eSearchIndexSettings.load(undefined);
		(window as { RocketChatDesktop?: unknown }).RocketChatDesktop = undefined;
		jest.restoreAllMocks();
	});

	it('opens the desktop index with the derived wrap key when E2EE becomes ready, and stops using it on logout', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;

		await becomeReady();

		expect(bridge.open).toHaveBeenCalledTimes(1);
		const [scope] = bridge.open.mock.calls[0];
		expect(scope.userId).toBe('u1');
		expect(toHex(scope.wrapKey as Uint8Array)).toBe(toHex(await deriveSearchIndexWrapKey(privateKey, 'u1')));
		expect(e2eSearchIndexSession.getActiveBackend()).toBeDefined();

		await e2e.stopClient();

		expect(e2eSearchIndexSession.getActiveBackend()).toBeUndefined();
	});

	it('does not index a decrypted message of a room that the user did not choose', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		Subscriptions.state.replaceAll([
			{ _id: 's1', rid: 'r1', u: { _id: 'u1' } },
			{ _id: 's3', rid: 'r3', u: { _id: 'u1' } },
		] as never);
		const encrypted = {
			_id: 'm3',
			rid: 'r3',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		};
		const decrypted = { ...encrypted, e2e: 'done', msg: 'words of a room that is not chosen' };
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue({ decryptMessage: jest.fn(async () => decrypted) } as never);
		jest.spyOn(e2e, 'parseQuoteAttachment').mockImplementation(async (message) => message);

		await becomeReady();
		await e2e.decryptMessage(encrypted as never);
		await e2eSearchIndexWriter.flush();

		expect(bridge.upsert).not.toHaveBeenCalled();

		await e2e.stopClient();
	});

	it('sends the deletes of a chosen room to the index, and none of another room', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;

		await becomeReady();
		roomMessageDeletes.emit('deleteMessage', { _id: 'gone-r2', rid: 'r2' });
		roomMessageDeletes.emit('deleteMessageBulk', { rid: 'r2', ids: ['gone-bulk-r2'] });
		roomMessageDeletes.emit('deleteMessage', { _id: 'gone-r1', rid: 'r1' });
		await e2eSearchIndexWriter.flush();

		await waitFor(() => expect(bridge.remove).toHaveBeenCalled());
		expect(bridge.remove.mock.calls).toEqual([[['gone-r1']]]);

		await e2e.stopClient();
	});

	it('indexes a message that decryptMessage decrypts while the index is open, and nothing after logout', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const encrypted = {
			_id: 'm1',
			rid: 'r1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		};
		const decrypted = { ...encrypted, e2e: 'done', msg: 'budget review on friday' };
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue({ decryptMessage: jest.fn(async () => decrypted) } as never);
		jest.spyOn(e2e, 'parseQuoteAttachment').mockImplementation(async (message) => message);

		await becomeReady();
		await e2e.decryptMessage(encrypted as never);
		await e2eSearchIndexWriter.flush();

		expect(bridge.upsert).toHaveBeenCalledTimes(1);
		expect(bridge.upsert.mock.calls[0][0]).toEqual([expect.objectContaining({ id: 'm1', rid: 'r1', body: 'budget review on friday' })]);

		await e2e.stopClient();
		await e2e.decryptMessage(encrypted as never);
		await e2eSearchIndexWriter.flush();

		expect(bridge.upsert).toHaveBeenCalledTimes(1);
	});

	it('with a backfill depth of 0, does not index an old message that the user scrolls back to, but indexes it for the crawler', async () => {
		userSettings.u1 = { ...settingsOf(['r1']), backfillMonths: 0 };
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const old = {
			_id: 'old',
			rid: 'r1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(Date.now() - 24 * 60 * 60 * 1000),
			_updatedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
		};
		jest
			.spyOn(e2e, 'getInstanceByRoomId')
			.mockResolvedValue({ decryptMessage: jest.fn(async (message) => ({ ...message, e2e: 'done', msg: 'old plan' })) } as never);
		jest.spyOn(e2e, 'parseQuoteAttachment').mockImplementation(async (message) => message);

		await becomeReady();
		await e2e.decryptMessage(old as never);
		await e2eSearchIndexWriter.flush();
		expect(bridge.upsert).not.toHaveBeenCalled();

		await e2e.decryptMessage(old as never, { quoteDepth: 0, depthChecked: true });
		await e2eSearchIndexWriter.flush();
		expect(bridge.upsert.mock.calls.flatMap(([docs]) => docs.map((doc) => doc.id))).toEqual(['old']);

		await e2e.stopClient();
	});

	it('indexes the last message of a room that is not open when the client decrypts it for the room list', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const encrypted = {
			_id: 'm-last',
			rid: 'r1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		};
		const decrypted = { ...encrypted, e2e: 'done', msg: 'invoice sent to the client' };
		Subscriptions.state.replaceAll([{ _id: 's1', rid: 'r1', u: { _id: 'u1' }, encrypted: true, lastMessage: encrypted } as never]);
		const room = { roomId: 'r1', decryptMessage: jest.fn(async () => decrypted) };

		await becomeReady();
		await E2ERoom.prototype.decryptSubscription.call(room as never);
		await e2eSearchIndexWriter.flush();

		expect(bridge.upsert).toHaveBeenCalledTimes(1);
		expect(bridge.upsert.mock.calls[0][0]).toEqual([
			expect.objectContaining({ id: 'm-last', rid: 'r1', body: 'invoice sent to the client' }),
		]);
	});

	it('does not index the last message of a room when its decrypt ends after the logout', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const encrypted = {
			_id: 'm-last',
			rid: 'r1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		};
		Subscriptions.state.replaceAll([{ _id: 's1', rid: 'r1', u: { _id: 'u1' }, encrypted: true, lastMessage: encrypted } as never]);
		const decrypt = deferred<unknown>();
		const room = { roomId: 'r1', decryptMessage: jest.fn(() => decrypt.promise) };

		await becomeReady();
		const decrypting = E2ERoom.prototype.decryptSubscription.call(room as never);
		await e2e.stopClient();
		decrypt.resolve({ ...encrypted, e2e: 'done', msg: 'invoice sent to the client' });
		await decrypting;
		await e2eSearchIndexWriter.flush();

		expect(bridge.upsert).not.toHaveBeenCalled();
	});

	it('removes a message from the index when it arrives again as a deletion placeholder, and does not index it again', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const encrypted = {
			_id: 'm-deleted',
			rid: 'r1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		};
		const decrypted = { ...encrypted, e2e: 'done', msg: 'budget review on friday' };
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue({ decryptMessage: jest.fn(async () => decrypted) } as never);
		jest.spyOn(e2e, 'parseQuoteAttachment').mockImplementation(async (message) => message);

		await becomeReady();
		await e2e.decryptMessage(encrypted as never);
		await e2eSearchIndexWriter.flush();
		expect(bridge.upsert).toHaveBeenCalledTimes(1);

		const placeholder = { ...encrypted, t: 'rm', msg: '', editedAt: new Date(), editedBy: { _id: 'u2', username: 'bob' } };
		await e2e.decryptMessage(placeholder as never);
		await e2eSearchIndexWriter.flush();

		expect(bridge.remove).toHaveBeenCalledWith(['m-deleted']);

		// A decrypt of the old version that ends after the delete does not bring its text back.
		await e2e.decryptMessage(encrypted as never);
		await e2eSearchIndexWriter.flush();
		expect(bridge.upsert).toHaveBeenCalledTimes(1);

		await e2e.stopClient();
	});

	it('indexes a live message that failed to decrypt (room key missing) after the room key arrives', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const encrypted = {
			_id: 'm1',
			rid: 'r1',
			t: 'e2e',
			e2e: 'pending',
			msg: 'ciphertext',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		};
		const roomDecrypt = jest
			.fn()
			.mockResolvedValueOnce({ ...encrypted, e2e: 'done', msg: 'E2E_Key_Error', decryptFailed: true })
			.mockResolvedValue({ ...encrypted, e2e: 'done', msg: 'budget review on friday' });
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue({ decryptMessage: roomDecrypt } as never);
		jest.spyOn(e2e, 'parseQuoteAttachment').mockImplementation(async (message) => message);

		await becomeReady();
		await e2e.decryptMessage(encrypted as never);
		await e2eSearchIndexWriter.flush();

		expect(bridge.upsert).not.toHaveBeenCalled();

		e2e.emit('E2E_ROOM_READY', 'r1');

		await waitFor(() => expect(bridge.upsert).toHaveBeenCalledTimes(1));
		expect(bridge.upsert.mock.calls[0][0]).toEqual([expect.objectContaining({ id: 'm1', rid: 'r1', body: 'budget review on friday' })]);
		expect(roomDecrypt).toHaveBeenLastCalledWith(expect.objectContaining({ _id: 'm1', e2e: 'pending', msg: 'ciphertext' }));

		await e2e.stopClient();
	});

	it('keeps a live message that failed to decrypt for a retry only in a room that the user chose', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const onDecryptFailed = jest.spyOn(e2eSearchIndexRuntime, 'onDecryptFailed');
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue({
			decryptMessage: jest.fn(async (message) => ({ ...message, e2e: 'done', msg: 'E2E_Key_Error', decryptFailed: true })),
		} as never);
		jest.spyOn(e2e, 'parseQuoteAttachment').mockImplementation(async (message) => message);

		await becomeReady();
		for (const rid of ['r1', 'r2']) {
			await e2e.decryptMessage({
				_id: `m-${rid}`,
				rid,
				t: 'e2e',
				e2e: 'pending',
				msg: 'ciphertext',
				u: { _id: 'u2', username: 'bob' },
				ts: new Date(),
				_updatedAt: new Date(),
			} as never);
		}

		expect(onDecryptFailed.mock.calls.map(([message]) => message.rid)).toEqual(['r1']);

		await e2e.stopClient();
	});

	it('does not index a message whose decrypt ends after the user left its room (for example, a quoted message)', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const encrypted = {
			_id: 'm2',
			rid: 'r2',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		};
		Subscriptions.state.replaceAll([
			{ _id: 's1', rid: 'r1', u: { _id: 'u1' } },
			{ _id: 's2', rid: 'r2', u: { _id: 'u1' } },
		] as never);
		userSettings.u1 = settingsOf(['r1', 'r2']);
		const roomDecrypt = deferred<unknown>();
		const decryptInRoom = jest.fn(() => roomDecrypt.promise);
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue({ decryptMessage: decryptInRoom } as never);
		jest.spyOn(e2e, 'parseQuoteAttachment').mockImplementation(async (message) => message);

		await becomeReady();
		const decrypting = e2e.decryptMessage(encrypted as never);
		await waitFor(() => expect(decryptInRoom).toHaveBeenCalled());

		// The user leaves the room while the decrypt runs.
		Subscriptions.state.replaceAll([{ _id: 's1', rid: 'r1', u: { _id: 'u1' } }] as never);
		roomDecrypt.resolve({ ...encrypted, e2e: 'done', msg: 'left room words' });
		await decrypting;
		await e2eSearchIndexWriter.flush();

		expect(bridge.upsert).not.toHaveBeenCalled();

		await e2e.stopClient();
	});

	it('does not index a message whose decrypt ends after another user logged in on the same page', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		const encrypted = {
			_id: 'm3',
			rid: 'r1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		};
		const decrypted = { ...encrypted, e2e: 'done', msg: 'words of the first user' };
		jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue({ decryptMessage: jest.fn(async () => decrypted) } as never);
		const quote = deferred<never>();
		const parseQuote = jest.spyOn(e2e, 'parseQuoteAttachment').mockImplementation(() => quote.promise);

		await becomeReady();
		const decrypting = e2e.decryptMessage(encrypted as never);
		await waitFor(() => expect(parseQuote).toHaveBeenCalled());

		// Another user logs in with no page reload, and the index of that user opens.
		await e2e.stopClient();
		Subscriptions.state.replaceAll([{ _id: 's3', rid: 'r1', u: { _id: 'u3' } }] as never);
		const { privateKey: privateKeyOfSecondUser } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u3';
		e2e.privateKey = privateKeyOfSecondUser;
		await becomeReady();
		expect(e2eSearchIndexSession.getActiveBackend()).toBeDefined();

		quote.resolve(decrypted as never);
		await decrypting;
		await e2eSearchIndexWriter.flush();

		expect(bridge.upsert).not.toHaveBeenCalled();

		await e2e.stopClient();
	});

	it('asks to decrypt the failed messages of a room again only after the old keys of the room are loaded', async () => {
		(e2e as unknown as { userId: string }).userId = 'u1';
		Rooms.state.store({ _id: 'r1', t: 'p', encrypted: true } as never);
		const oldKeys = deferred<void>();
		jest.spyOn(E2ERoom.prototype, 'handshake').mockResolvedValue(undefined);
		jest.spyOn(E2ERoom.prototype, 'decryptOldRoomKeys').mockReturnValue(oldKeys.promise);
		const decryptPending = jest.spyOn(E2ERoom.prototype, 'decryptPendingMessages').mockResolvedValue(undefined);
		jest.spyOn(E2ERoom.prototype, 'decryptSubscription').mockResolvedValue(undefined);
		const roomReady = jest.fn();
		const off = e2e.on('E2E_ROOM_READY', roomReady);

		const e2eRoom = await e2e.getInstanceByRoomId('r1');
		e2eRoom?.setState('ESTABLISHING');
		e2eRoom?.setState('READY');
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(e2eRoom?.isReady()).toBe(true);
		expect(roomReady).not.toHaveBeenCalled();
		expect(decryptPending).not.toHaveBeenCalled();

		oldKeys.resolve();
		await waitFor(() => expect(roomReady).toHaveBeenCalledWith('r1'));
		expect(decryptPending).toHaveBeenCalledTimes(1);

		off();
		Rooms.state.delete('r1');
		await e2e.stopClient();
	});

	it('indexes nothing and requests no history when the desktop app reports the index as unavailable', async () => {
		bridge.open.mockResolvedValue({ schemaVersion: 1, unavailable: 'basic-text-backend' });
		// jsdom has no `fetch`: a history request of the crawler would reach this mock.
		const fetchSpy = jest.fn(async (_url: unknown, _init?: unknown): Promise<Response> => {
			throw new Error('no network in this spec');
		});
		Object.assign(globalThis, { fetch: fetchSpy });
		SubscriptionsCachedStore.useReady.setState(true);
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;

		await becomeReady();
		await e2eSearchIndexRuntime.whenSettled();

		expect(bridge.open).toHaveBeenCalledTimes(1);
		expect(e2eSearchIndexSession.getStatus()).toBe('unavailable');
		expect(e2eSearchIndexSession.getActiveBackend()).toBeUndefined();
		expect(e2eSearchIndexRuntime.getScheduler()).toBeUndefined();
		expect(fetchSpy.mock.calls.filter(([url]) => String(url).includes('chat.syncMessages'))).toEqual([]);
		expect(bridge.getRoomState).not.toHaveBeenCalled();
		expect(bridge.upsert).not.toHaveBeenCalled();

		delete (globalThis as { fetch?: unknown }).fetch;
		await e2e.stopClient();
	});

	it('does not open the index, and wipes nothing, when the user did not turn the local search on in the desktop app', async () => {
		userSettings.u1 = settingsOf(['r1'], false);
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;

		await becomeReady();

		expect(bridge.getSettings).toHaveBeenCalledWith('u1');
		expect(bridge.open).not.toHaveBeenCalled();
		expect(bridge.wipe).not.toHaveBeenCalled();
		expect(e2eSearchIndexSession.getActiveBackend()).toBeUndefined();

		await e2e.stopClient();
	});

	it('stops using the index without a wipe when the desktop app turns the local search off, and opens it again when it turns on', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;

		await becomeReady();
		expect(e2eSearchIndexSession.getActiveBackend()).toBeDefined();

		changeSettings(settingsOf(['r1'], false));
		await e2eSearchIndexSession.whenSettled();

		expect(bridge.wipe).not.toHaveBeenCalled();
		expect(e2eSearchIndexSession.getActiveBackend()).toBeUndefined();

		changeSettings(settingsOf(['r1']));
		await e2eSearchIndexSession.whenSettled();

		expect(bridge.open).toHaveBeenCalledTimes(2);
		expect(e2eSearchIndexSession.getActiveBackend()).toBeDefined();

		await e2e.stopClient();
	});

	it('removes the rows of a room that the user removed in the desktop app, and starts the backfill of a room indexed from the search', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		await becomeReady();
		const onRoomRemoved = jest.spyOn(e2eSearchIndexRuntime, 'onRoomRemoved').mockResolvedValue(undefined);
		const requestRoomCatchUp = jest.spyOn(e2eSearchIndexRuntime, 'requestRoomCatchUp');

		changeSettings(settingsOf([]));

		expect(onRoomRemoved.mock.calls).toEqual([['r1']]);

		userSettings.u1 = settingsOf([]);
		const started = startIndexingSearchRoom('r1');
		// The desktop app needs the user activation of the click: the call reaches the bridge before any await.
		expect(bridge.indexRoom).toHaveBeenCalledWith('r1');
		await expect(started).resolves.toBe(true);

		expect(e2eSearchIndexSettings.get()?.rooms).toEqual(['r1']);
		expect(requestRoomCatchUp).toHaveBeenCalledWith('r1');

		await e2e.stopClient();
	});

	it('restarts the crawler when a number changes in the desktop settings, and not when only the rooms change', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		await becomeReady();
		const restartScheduler = jest.spyOn(e2eSearchIndexRuntime, 'restartScheduler');
		const before = e2eSearchIndexRuntime.getScheduler();
		expect(before).toBeDefined();

		changeSettings(settingsOf(['r1', 'r2']));
		expect(restartScheduler).not.toHaveBeenCalled();

		changeSettings({ ...settingsOf(['r1', 'r2']), pauseSeconds: 30 });
		expect(restartScheduler).toHaveBeenCalledTimes(1);
		await waitFor(() => {
			const after = e2eSearchIndexRuntime.getScheduler();
			expect(after).toBeDefined();
			expect(after).not.toBe(before);
		});

		await e2e.stopClient();
	});

	it.each([
		['a deeper history', { backfillMonths: 24 }, true],
		['a message limit removed', { maxMessagesPerRoom: 0 }, true],
		['a lower message limit', { maxMessagesPerRoom: 100 }, false],
		['a shorter history', { backfillMonths: 6 }, false],
	] as const)('reads again the rooms that a limit stopped only after a limit grew: %s', async (_case, change, reopen) => {
		userSettings.u1 = { ...settingsOf(['r1']), maxMessagesPerRoom: 500 };
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		await becomeReady();
		const restartScheduler = jest.spyOn(e2eSearchIndexRuntime, 'restartScheduler');

		changeSettings({ ...userSettings.u1, ...change });

		expect(restartScheduler).toHaveBeenCalledWith({ reopenLimitedRooms: reopen });

		await e2e.stopClient();
	});

	it('removes at open the rows of a room that the user removed in the desktop app while the page was closed', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		Subscriptions.state.replaceAll([
			{ _id: 's1', rid: 'r1', u: { _id: 'u1' } },
			{ _id: 's2', rid: 'r2', u: { _id: 'u1' } },
		] as never);
		bridge.listRooms.mockResolvedValue(['r1', 'r2']);
		SubscriptionsCachedStore.useReady.setState(true);
		// A recent catch-up: the open keeps the index and removes only the rooms that are not chosen.
		createSearchIndexSyncTimeStore(e2eSearchIndexNamespace, () => 'u1').write(Date.now());

		await becomeReady();
		await waitFor(() => expect(bridge.removeRoom).toHaveBeenCalled());

		expect(bridge.removeRoom.mock.calls).toEqual([['r2']]);

		SubscriptionsCachedStore.useReady.setState(false);
		await e2e.stopClient();
	});

	it('loads the settings again when the same user logs in after a logout', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;

		await becomeReady();
		await e2e.stopClient();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		await becomeReady();

		expect(bridge.getSettings.mock.calls).toEqual([['u1'], ['u1']]);
		expect(e2eSearchIndexSession.getActiveBackend()).toBeDefined();

		await e2e.stopClient();
	});

	it('sends the names of the encrypted rooms to the desktop app once the settings loaded, and again only when they change', async () => {
		(e2e as unknown as { userId: string }).userId = 'u1';
		Subscriptions.state.replaceAll([
			{ _id: 's1', rid: 'r1', u: { _id: 'u1' }, encrypted: true, name: 'secret', fname: 'Secret' },
			{ _id: 's2', rid: 'r2', u: { _id: 'u1' }, name: 'general' },
		] as never);

		await becomeReady();

		expect(bridge.setRoomNames.mock.calls).toEqual([[[{ rid: 'r1', name: 'Secret' }]]]);

		Subscriptions.state.replaceAll([
			{ _id: 's1', rid: 'r1', u: { _id: 'u1' }, encrypted: true, name: 'secret', fname: 'Secret' },
			{ _id: 's2', rid: 'r2', u: { _id: 'u1' }, name: 'general', ts: new Date() },
		] as never);
		expect(bridge.setRoomNames).toHaveBeenCalledTimes(1);

		Subscriptions.state.replaceAll([{ _id: 's3', rid: 'r3', u: { _id: 'u1' }, encrypted: true, name: 'other' }] as never);
		expect(bridge.setRoomNames).toHaveBeenLastCalledWith([{ rid: 'r3', name: 'other' }]);

		await e2e.stopClient();
	});

	it('keeps the name of a chosen room after its encryption was turned off, and does not crawl that room', async () => {
		const { privateKey } = await generate();
		(e2e as unknown as { userId: string }).userId = 'u1';
		e2e.privateKey = privateKey;
		Subscriptions.state.replaceAll([
			{ _id: 's1', rid: 'r1', u: { _id: 'u1' }, encrypted: false, name: 'secret', fname: 'Secret' },
			{ _id: 's2', rid: 'r2', u: { _id: 'u1' }, name: 'general' },
		] as never);

		await becomeReady();

		expect(bridge.setRoomNames).toHaveBeenLastCalledWith([{ rid: 'r1', name: 'Secret' }]);
		expect(e2eSearchIndexRuntime.getProgress()?.rooms).toBe(0);

		await e2e.stopClient();
	});

	describe('quoted message links', () => {
		const loopingMessage = () => ({
			_id: 'm-loop',
			rid: 'r1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'u2', username: 'bob' },
			ts: new Date(),
			_updatedAt: new Date(),
		});

		let quoteChainLimit: number;

		beforeEach(() => {
			quoteChainLimit = 2;
			const peek = settings.peek.bind(settings);
			jest.spyOn(settings, 'peek').mockImplementation(((id: string) => {
				if (id === 'Site_Url') return 'http://localhost:3000';
				if (id === 'Message_QuoteChainLimit') return quoteChainLimit;
				return peek(id);
			}) as never);
			// The message quotes itself, so each decrypt finds the same link again.
			jest.spyOn(e2e, 'getInstanceByRoomId').mockResolvedValue({
				decryptMessage: jest.fn(async (message: object) => ({ ...message, e2e: 'done', msg: 'see http://localhost:3000/?msg=m-loop' })),
			} as never);
			jest.spyOn(sdk.rest, 'get').mockImplementation((async () => ({
				message: { ...loopingMessage(), ts: new Date().toISOString(), _updatedAt: new Date().toISOString() },
			})) as never);
		});

		it('follows a message that quotes itself only down to the quote chain limit', async () => {
			await e2e.decryptMessage(loopingMessage() as never);

			expect(sdk.rest.get).toHaveBeenCalledTimes(2);
		});

		it('still resolves the direct quote when the quote chain limit is 0, as limitQuoteChain still shows one quote', async () => {
			quoteChainLimit = 0;

			await e2e.decryptMessage(loopingMessage() as never);

			expect(sdk.rest.get).toHaveBeenCalledTimes(1);
		});

		it('follows no quoted message link when the quote depth is 0, as the search index crawler asks', async () => {
			const decrypted = await e2e.decryptMessage(loopingMessage() as never, { quoteDepth: 0 });

			expect(sdk.rest.get).not.toHaveBeenCalled();
			expect(decrypted.msg).toBe('see http://localhost:3000/?msg=m-loop');
		});
	});
});
