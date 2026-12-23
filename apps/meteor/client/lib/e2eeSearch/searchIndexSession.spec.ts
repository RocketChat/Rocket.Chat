import type { E2EESearchOpenResult, ISearchIndexBackend } from '@rocket.chat/desktop-api';
import { Emitter } from '@rocket.chat/emitter';

import { generate } from '../e2ee/crypto/rsa';
import { createSearchIndexSession, deriveSearchIndexWrapKey } from './searchIndexSession';

const methods = ['open', 'upsert', 'remove', 'removeRoom', 'listRooms', 'search', 'getRoomState', 'setRoomState', 'stats', 'wipe'] as const;

const createBackend = () => {
	const backend = Object.fromEntries(
		methods.map((method) => [method, jest.fn(async () => undefined)]),
	) as unknown as jest.Mocked<ISearchIndexBackend>;
	backend.open.mockResolvedValue({ schemaVersion: 1 });
	return backend;
};

const createSource = (privateKey: CryptoKey | undefined, userId: string | undefined = 'u1') => {
	const emitter = new Emitter<{ E2E_STATE_CHANGED: { prevState: string; nextState: string } }>();
	const state: { userId: string | undefined; privateKey: CryptoKey | undefined; current: string } = {
		userId,
		privateKey,
		current: 'NOT_STARTED',
	};
	return {
		state,
		source: {
			on: (type: 'E2E_STATE_CHANGED', handler: (change: { prevState: string; nextState: string }) => void) => emitter.on(type, handler),
			getUserId: () => state.userId,
			getPrivateKey: () => state.privateKey,
		},
		setState: (nextState: string) => {
			const prevState = state.current;
			state.current = nextState;
			emitter.emit('E2E_STATE_CHANGED', { prevState, nextState });
		},
	};
};

const holdOpen = (backend: jest.Mocked<ISearchIndexBackend>) => {
	let resolveOpen: (value: E2EESearchOpenResult) => void = () => undefined;
	let markOpened: () => void = () => undefined;
	const opened = new Promise<void>((resolve) => {
		markOpened = resolve;
	});
	backend.open.mockImplementation(
		() =>
			new Promise((resolve) => {
				resolveOpen = resolve;
				markOpened();
			}),
	);
	return { opened, resolveOpen: (value: E2EESearchOpenResult) => resolveOpen(value) };
};

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

let privateKey: CryptoKey;
let otherPrivateKey: CryptoKey;

beforeAll(async () => {
	privateKey = (await generate()).privateKey;
	otherPrivateKey = (await generate()).privateKey;
});

describe('deriveSearchIndexWrapKey', () => {
	it('gives 32 bytes', async () => {
		const wrapKey = await deriveSearchIndexWrapKey(privateKey, 'u1');

		expect(wrapKey).toBeInstanceOf(Uint8Array);
		expect(wrapKey.byteLength).toBe(32);
	});

	it('gives the same bytes for the same key, also after the key is exported and imported again', async () => {
		const jwk = await crypto.subtle.exportKey('jwk', privateKey);
		const reimported = await crypto.subtle.importKey('jwk', jwk, { name: 'RSA-OAEP', hash: 'SHA-256' }, true, ['decrypt']);

		const first = toHex(await deriveSearchIndexWrapKey(privateKey, 'u1'));

		expect(toHex(await deriveSearchIndexWrapKey(privateKey, 'u1'))).toBe(first);
		expect(toHex(await deriveSearchIndexWrapKey(reimported, 'u1'))).toBe(first);
	});

	it('gives other bytes for another private key', async () => {
		expect(toHex(await deriveSearchIndexWrapKey(otherPrivateKey, 'u1'))).not.toBe(toHex(await deriveSearchIndexWrapKey(privateKey, 'u1')));
	});

	it('gives other bytes for another user with the same key', async () => {
		expect(toHex(await deriveSearchIndexWrapKey(privateKey, 'u2'))).not.toBe(toHex(await deriveSearchIndexWrapKey(privateKey, 'u1')));
	});

	it('does not contain the private exponent', async () => {
		const { d } = await crypto.subtle.exportKey('jwk', privateKey);
		const wrapKey = await deriveSearchIndexWrapKey(privateKey, 'u1');

		const exponent = Buffer.from(d as string, 'base64url');

		expect(exponent.indexOf(Buffer.from(wrapKey))).toBe(-1);
	});
});

describe('createSearchIndexSession', () => {
	it('opens the index with the user ID and the derived wrap key when E2EE is ready', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(1);
		const [scope] = backend.open.mock.calls[0];
		expect(Object.keys(scope).sort()).toEqual(['userId', 'wrapKey']);
		expect(scope.userId).toBe('u1');
		expect(toHex(scope.wrapKey as Uint8Array)).toBe(toHex(await deriveSearchIndexWrapKey(privateKey, 'u1')));
		expect(session.getActiveBackend()).toBeDefined();
	});

	it('sends no private key material across the bridge', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();

		const jwk = await crypto.subtle.exportKey('jwk', privateKey);
		const [scope] = backend.open.mock.calls[0];
		const sent = JSON.stringify(scope, (_key, value) => (value instanceof Uint8Array ? Buffer.from(value).toString('base64url') : value));
		for (const part of ['d', 'p', 'q', 'dp', 'dq', 'qi'] as const) {
			expect(sent).not.toContain(jwk[part]);
		}
		expect(Object.values(scope).some((value) => typeof value === 'object' && value !== null && 'algorithm' in value)).toBe(false);
	});

	it('opens also in the save-password state, and only once for the same user', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		setState('LOADING_KEYS');
		setState('SAVE_PASSWORD');
		await session.whenSettled();
		setState('READY');
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(1);
		expect(session.getActiveBackend()).toBeDefined();
	});

	it('is not active before the open resolves', async () => {
		const backend = createBackend();
		const { opened, resolveOpen } = holdOpen(backend);
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		expect(session.getStatus()).toBe('closed');

		setState('READY');
		await opened;

		expect(backend.open).toHaveBeenCalled();
		expect(session.getActiveBackend()).toBeUndefined();
		expect(session.getStatus()).toBe('opening');

		resolveOpen({ schemaVersion: 1 });
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeDefined();
		expect(session.getStatus()).toBe('open');
	});

	it('stops using the index on logout, and opens it again on the next login', async () => {
		const backend = createBackend();
		const { source, state, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		state.userId = undefined;
		state.privateKey = undefined;
		setState('DISABLED');

		expect(session.getActiveBackend()).toBeUndefined();
		expect(session.getStatus()).toBe('closed');

		state.userId = 'u1';
		state.privateKey = privateKey;
		setState('READY');
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(2);
		expect(session.getActiveBackend()).toBeDefined();
	});

	it('opens the index of the new user after a logout and a login as another user', async () => {
		const backend = createBackend();
		const { source, state, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		setState('DISABLED');
		state.userId = 'u2';
		state.privateKey = otherPrivateKey;
		setState('READY');
		await session.whenSettled();

		const [scope] = backend.open.mock.calls[1];
		expect(scope.userId).toBe('u2');
		expect(toHex(scope.wrapKey as Uint8Array)).toBe(toHex(await deriveSearchIndexWrapKey(otherPrivateKey, 'u2')));
	});

	it('closes the index of the previous user and opens the index of the new user after a login as another user with no logout', async () => {
		const backend = createBackend();
		const close = jest.fn(async () => undefined);
		backend.close = close;
		const { source, state, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		// `loginWithToken` on the same page: the user changes, and E2EE starts again for the new user with no logout.
		state.userId = 'u2';
		state.privateKey = otherPrivateKey;

		expect(session.getActiveBackend()).toBeUndefined();

		setState('READY');
		await session.whenSettled();

		expect(close).toHaveBeenCalledTimes(1);
		expect(backend.open).toHaveBeenCalledTimes(2);
		expect(close.mock.invocationCallOrder[0]).toBeLessThan(backend.open.mock.invocationCallOrder[1]);
		const [scope] = backend.open.mock.calls[1];
		expect(scope.userId).toBe('u2');
		expect(toHex(scope.wrapKey as Uint8Array)).toBe(toHex(await deriveSearchIndexWrapKey(otherPrivateKey, 'u2')));
		expect(session.getActiveBackend()).toBeDefined();
	});

	it('closes the index of the previous user when another user logs in with no logout, before E2EE of the new user is ready', async () => {
		const backend = createBackend();
		backend.close = jest.fn(async () => undefined);
		const listener = jest.fn();
		const { source, state, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		session.subscribe(listener);
		state.userId = 'u2';
		state.privateKey = undefined;
		setState('ENTER_PASSWORD');
		await session.whenSettled();

		expect(backend.close).toHaveBeenCalledTimes(1);
		expect(backend.open).toHaveBeenCalledTimes(1);
		expect(listener).toHaveBeenCalledTimes(1);
		expect(session.getActiveBackend()).toBeUndefined();

		session.recheck();
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(1);
	});

	it('does not activate an open of the previous user that resolves after a login as another user', async () => {
		const backend = createBackend();
		const { opened, resolveOpen } = holdOpen(backend);
		const { source, state, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await opened;
		state.userId = 'u2';
		setState('ENTER_PASSWORD');
		resolveOpen({ schemaVersion: 1 });
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeUndefined();
	});

	it('does not activate an open that resolves after the logout', async () => {
		const backend = createBackend();
		const { opened, resolveOpen } = holdOpen(backend);
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await opened;
		setState('DISABLED');
		resolveOpen({ schemaVersion: 1 });
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeUndefined();
	});

	it.each(['ERROR', 'NOT_STARTED'])('stops using the index when E2EE goes to %s', async (stoppedState) => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		setState(stoppedState);

		expect(session.getActiveBackend()).toBeUndefined();
	});

	it('closes the index on logout when the desktop app offers close', async () => {
		const backend = createBackend();
		backend.close = jest.fn(async () => undefined);
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		setState('DISABLED');
		await session.whenSettled();

		expect(backend.close).toHaveBeenCalledTimes(1);
		expect(backend.wipe).not.toHaveBeenCalled();
		expect(session.getActiveBackend()).toBeUndefined();
	});

	it('closes nothing on logout when no index is open', async () => {
		const backend = createBackend();
		backend.close = jest.fn(async () => undefined);
		const { source, setState } = createSource(privateKey);
		createSearchIndexSession(source, { getBackend: () => backend });

		setState('DISABLED');

		expect(backend.close).not.toHaveBeenCalled();
	});

	it('reports a failed close and stays inactive', async () => {
		const backend = createBackend();
		const error = new Error('close failed');
		backend.close = jest.fn(async () => {
			throw error;
		});
		const onError = jest.fn();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend, onError });

		setState('READY');
		await session.whenSettled();
		setState('DISABLED');
		await session.whenSettled();

		expect(onError).toHaveBeenCalledWith(error);
		expect(session.getActiveBackend()).toBeUndefined();
	});

	it('only stops using the index on logout when the desktop app has no close (the desktop app closes it itself)', async () => {
		const backend = createBackend();
		const onError = jest.fn();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend, onError });

		setState('READY');
		await session.whenSettled();
		setState('DISABLED');
		await session.whenSettled();

		expect(backend.close).toBeUndefined();
		expect(onError).not.toHaveBeenCalled();
		expect(session.getActiveBackend()).toBeUndefined();
	});

	it('does nothing when no backend exists (normal browser, old desktop)', async () => {
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => undefined });

		setState('READY');
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeUndefined();
	});

	it('does not open without a private key', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(undefined);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();

		expect(backend.open).not.toHaveBeenCalled();
	});

	it('reports a failed open, stays inactive, and tries again on the next ready state', async () => {
		const backend = createBackend();
		backend.open.mockRejectedValueOnce(new Error('index locked'));
		const onError = jest.fn();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend, onError });

		setState('READY');
		await session.whenSettled();

		expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'index locked' }));
		expect(session.getActiveBackend()).toBeUndefined();
		expect(session.getStatus()).toBe('failed');

		setState('SAVE_PASSWORD');
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(2);
		expect(session.getActiveBackend()).toBeDefined();
		expect(session.getStatus()).toBe('open');
	});

	it('does not use an index that the desktop app reports as locked, and opens it again on the next ready state', async () => {
		const backend = createBackend();
		backend.open.mockResolvedValueOnce({ schemaVersion: 1, locked: true });
		const onError = jest.fn();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend, onError });

		setState('READY');
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeUndefined();
		expect(session.getStatus()).toBe('failed');
		expect(onError).not.toHaveBeenCalled();

		setState('SAVE_PASSWORD');
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(2);
		expect(session.getActiveBackend()).toBeDefined();
	});

	it('stops listening after dispose', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		session.dispose();
		setState('READY');
		await session.whenSettled();

		expect(backend.open).not.toHaveBeenCalled();
	});

	it('tells the subscribers when the active backend changes, at the open and at the logout', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });
		const seen: Array<ISearchIndexBackend | undefined> = [];
		session.subscribe(() => seen.push(session.getActiveBackend()));

		setState('READY');
		await session.whenSettled();
		setState('READY');
		await session.whenSettled();
		setState('DISABLED');

		expect(seen.map(Boolean)).toEqual([true, false]);
	});

	it('does not tell a subscriber that unsubscribed', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });
		const listener = jest.fn();
		const unsubscribe = session.subscribe(listener);

		unsubscribe();
		setState('READY');
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeDefined();
		expect(listener).not.toHaveBeenCalled();
	});

	it('tells the subscribers nothing when an open fails', async () => {
		const backend = createBackend();
		backend.open.mockRejectedValueOnce(new Error('index locked'));
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend, onError: () => undefined });
		const listener = jest.fn();
		session.subscribe(listener);

		setState('READY');
		await session.whenSettled();

		expect(listener).not.toHaveBeenCalled();
	});

	it('has no active index when the desktop app reports the index as unavailable, and keeps the reason', async () => {
		const backend = createBackend();
		backend.open.mockResolvedValueOnce({ schemaVersion: 1, unavailable: 'basic-text-backend' });
		backend.close = jest.fn(async () => undefined);
		const onError = jest.fn();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend, onError });

		setState('READY');
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeUndefined();
		expect(session.getStatus()).toBe('unavailable');
		// No index opened, so there is none to close.
		expect(backend.close).not.toHaveBeenCalled();
		expect(onError).not.toHaveBeenCalled();
	});

	it('asks the desktop app again on the next open after an unavailable result, and uses a normal result', async () => {
		const backend = createBackend();
		backend.open.mockResolvedValueOnce({ schemaVersion: 1, unavailable: 'keychain-timeout' });
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		expect(session.getStatus()).toBe('unavailable');

		// The user fixed the keyring and the settings changed: the session opens again.
		session.recheck();
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(2);
		expect(session.getActiveBackend()).toBeDefined();
		expect(session.getStatus()).toBe('open');
	});

	it('is closed, not unavailable, after a logout', async () => {
		const backend = createBackend();
		backend.open.mockResolvedValueOnce({ schemaVersion: 1, unavailable: 'no-encryption' });
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		setState('DISABLED');

		expect(session.getStatus()).toBe('closed');
	});
});

describe('createSearchIndexSession backend of one open', () => {
	it('forwards the calls of the active backend to the backend', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		await session.getActiveBackend()?.search({ text: 'needle' });
		backend.listRooms.mockResolvedValue(['r1']);

		expect(backend.search).toHaveBeenCalledWith({ text: 'needle' });
		expect(await session.getActiveBackend()?.listRooms()).toEqual(['r1']);
		expect(backend.listRooms).toHaveBeenCalledTimes(1);
	});

	it('forwards the cursor paging of the index when the desktop app offers it', async () => {
		const backend = createBackend();
		backend.searchRecentPage = jest.fn(async () => ({ hits: [] }));
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		await session.getActiveBackend()?.searchRecentPage?.({ text: 'needle' });

		expect(backend.searchRecentPage).toHaveBeenCalledWith({ text: 'needle' });
	});

	it('leaves out the cursor paging when the desktop app does not offer it', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeDefined();
		expect(session.getActiveBackend()?.searchRecentPage).toBeUndefined();
	});

	it('gives each open its own backend, also when the backend is one shared object', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		const first = session.getActiveBackend();
		setState('DISABLED');
		setState('READY');
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeDefined();
		expect(session.getActiveBackend()).not.toBe(first);
	});

	it('rejects each call of the backend of an ended session, so it reaches no index after a logout or a user switch', async () => {
		const backend = createBackend();
		const { source, state, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		const previous = session.getActiveBackend();
		state.userId = 'u2';
		setState('READY');
		await session.whenSettled();
		backend.upsert.mockClear();
		backend.setRoomState.mockClear();
		backend.removeRoom.mockClear();

		await expect(previous?.upsert([])).rejects.toThrow('The E2EE search index session has ended');
		await expect(previous?.setRoomState('r1', { backfillDone: true })).rejects.toThrow();
		await expect(previous?.removeRoom('r1')).rejects.toThrow();
		expect(backend.upsert).not.toHaveBeenCalled();
		expect(backend.setRoomState).not.toHaveBeenCalled();
		expect(backend.removeRoom).not.toHaveBeenCalled();

		const beforeLogout = session.getActiveBackend();
		expect(beforeLogout).toBeDefined();
		setState('DISABLED');
		await session.whenSettled();

		await expect(beforeLogout?.upsert([])).rejects.toThrow('The E2EE search index session has ended');
		await expect(beforeLogout?.listRooms()).rejects.toThrow();
		await expect(beforeLogout?.removeRoom('r1')).rejects.toThrow();
		expect(backend.upsert).not.toHaveBeenCalled();
		expect(backend.listRooms).not.toHaveBeenCalled();
		expect(backend.removeRoom).not.toHaveBeenCalled();
	});

	it('passes the index events of the desktop app to the user of the session, and none after the session ends', async () => {
		const backend = createBackend();
		let emit: (event: { type: 'lost' | 'changed' }) => void = () => undefined;
		backend.onIndexEvent = jest.fn((listener) => {
			emit = listener;
			return () => undefined;
		});
		const { source, state, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await session.whenSettled();
		const listener = jest.fn();
		session.getActiveBackend()?.onIndexEvent?.(listener);
		emit({ type: 'lost' });

		expect(listener).toHaveBeenCalledWith({ type: 'lost' });

		state.userId = undefined;
		state.privateKey = undefined;
		setState('DISABLED');
		await session.whenSettled();
		emit({ type: 'lost' });

		expect(listener).toHaveBeenCalledTimes(1);
	});

	it('closes an index whose open resolves after the logout', async () => {
		const backend = createBackend();
		backend.close = jest.fn(async () => undefined);
		const { opened, resolveOpen } = holdOpen(backend);
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend });

		setState('READY');
		await opened;
		setState('DISABLED');
		resolveOpen({ schemaVersion: 1 });
		await session.whenSettled();

		expect(session.getActiveBackend()).toBeUndefined();
		expect(backend.close).toHaveBeenCalledTimes(1);
	});
});

describe('createSearchIndexSession with the local search setting', () => {
	it('neither opens nor wipes the index of the user when the local search is off', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const listener = jest.fn();
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => false });
		session.subscribe(listener);

		setState('READY');
		await session.whenSettled();

		expect(backend.open).not.toHaveBeenCalled();
		expect(backend.wipe).not.toHaveBeenCalled();
		expect(backend.upsert).not.toHaveBeenCalled();
		expect(session.getActiveBackend()).toBeUndefined();
		expect(listener).not.toHaveBeenCalled();
	});

	it('opens the index and wipes nothing when the local search is allowed', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => true });

		setState('READY');
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(1);
		expect(backend.wipe).not.toHaveBeenCalled();
		expect(session.getActiveBackend()).toBeDefined();
	});

	it('reads the setting at each login: off leaves the index closed, on opens and activates', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		let allowed = false;
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => allowed });

		setState('READY');
		await session.whenSettled();
		expect(session.getActiveBackend()).toBeUndefined();

		setState('DISABLED');
		allowed = true;
		setState('READY');
		await session.whenSettled();

		expect(backend.wipe).not.toHaveBeenCalled();
		expect(backend.open).toHaveBeenCalledTimes(1);
		expect(session.getActiveBackend()).toBeDefined();
	});

	it('stops using the open index without a wipe or a close when a recheck finds that it is not allowed any more', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		let allowed = true;
		const listener = jest.fn();
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => allowed });
		session.subscribe(listener);

		setState('READY');
		await session.whenSettled();
		expect(session.getActiveBackend()).toBeDefined();

		allowed = false;
		session.recheck();
		await session.whenSettled();

		// The desktop app already deleted and closed the index.
		expect(backend.wipe).not.toHaveBeenCalled();
		expect(session.getActiveBackend()).toBeUndefined();
		expect(listener).toHaveBeenCalledTimes(2);
	});

	it('closes without a wipe an index whose open resolved after the local search went off', async () => {
		const backend = createBackend();
		backend.close = jest.fn(async () => undefined);
		const { opened, resolveOpen } = holdOpen(backend);
		const { source, setState } = createSource(privateKey);
		let allowed = true;
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => allowed });

		setState('READY');
		await opened;
		allowed = false;
		session.recheck();
		resolveOpen({ schemaVersion: 1 });
		await session.whenSettled();

		expect(backend.close).toHaveBeenCalledTimes(1);
		expect(backend.wipe).not.toHaveBeenCalled();
		expect(session.getActiveBackend()).toBeUndefined();
		expect(session.getStatus()).toBe('closed');
	});

	it('opens and activates the index when a recheck finds that it is allowed while E2EE is ready', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		let allowed = false;
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => allowed });

		setState('READY');
		await session.whenSettled();
		expect(session.getActiveBackend()).toBeUndefined();

		allowed = true;
		session.recheck();
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(1);
		expect(session.getActiveBackend()).toBeDefined();
	});

	it('does not open on a recheck while E2EE is not ready', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(privateKey);
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => true });

		session.recheck();
		await session.whenSettled();
		expect(backend.open).not.toHaveBeenCalled();

		setState('READY');
		await session.whenSettled();
		setState('DISABLED');
		session.recheck();
		await session.whenSettled();

		expect(backend.open).toHaveBeenCalledTimes(1);
		expect(session.getActiveBackend()).toBeUndefined();
	});

	it('wipes nothing in the disabled state, which also comes before the settings load', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(undefined);
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => false });

		setState('DISABLED');
		session.recheck();
		await session.whenSettled();

		expect(backend.wipe).not.toHaveBeenCalled();
	});

	it('wipes nothing while E2EE is locked when the local search is allowed', async () => {
		const backend = createBackend();
		const { source, setState } = createSource(undefined);
		const session = createSearchIndexSession(source, { getBackend: () => backend, isAllowed: () => true });

		setState('ENTER_PASSWORD');
		await session.whenSettled();

		expect(backend.wipe).not.toHaveBeenCalled();
	});
});
