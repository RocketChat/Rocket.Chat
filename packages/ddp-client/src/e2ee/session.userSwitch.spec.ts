import * as Rsa from './crypto/rsa';
import type { E2EStorageKey } from './dependencies';
import { E2EMemoryRecords } from './memoryRecords';
import { E2ESession } from './session';

const mockDecryptKey = jest.fn();
const mockEncryptKey = jest.fn(async (): Promise<object> => ({}));

jest.mock('./keychain', () => ({
	Keychain: class {
		decryptKey = mockDecryptKey;

		encryptKey = mockEncryptKey;
	},
}));

jest.mock('./crypto/rsa', () => ({
	importPrivateKey: jest.fn(async (jwk: { owner: string }) => ({ owner: jwk.owner })),
}));

const stored = new Map<E2EStorageKey, string>();
const getStoredItem = (key: E2EStorageKey) => stored.get(key) ?? null;
const setStoredItem = (key: E2EStorageKey, value: string) => void stored.set(key, value);

const rest = { get: jest.fn(), post: jest.fn() };

const e2e = new E2ESession({
	rest: rest as any,
	storage: {
		get: async (key) => getStoredItem(key),
		set: async (key, value) => setStoredItem(key, value),
		remove: async (key) => void stored.delete(key),
	},
	records: new E2EMemoryRecords(),
	supportsRoomType: () => true,
	describeFailure: (failure) => failure,
});

// The private key of each user, as the server stores it (encrypted with the user's E2EE password) and as the client
// stores it on the device after a decrypt.
const publicKeyOf = (userId: string) => JSON.stringify({ owner: userId, n: userId, kind: 'public' });
const privateKeyOf = (userId: string) => JSON.stringify({ owner: userId, n: userId, kind: 'private' });
const encryptedPrivateKeyOf = (userId: string) => `encrypted-private-key-of-${userId}`;

const serverKeysOf = (userId: string) => ({ public_key: publicKeyOf(userId), private_key: encryptedPrivateKeyOf(userId) });

const deferred = <T>() => {
	let resolve!: (value: T) => void;
	let reject!: (error: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
};

const untilCalled = async (mock: jest.Mock) => {
	for (let i = 0; i < 50 && mock.mock.calls.length === 0; i++) {
		await new Promise((resolve) => setTimeout(resolve, 0));
	}
	expect(mock).toHaveBeenCalled();
};

/** Starts a user with no key on this browser, who then enters the password. */
const startWithPassword = async (userId: string) => {
	await e2e.startClient(userId);
	expect(e2e.getState()).toBe('ENTER_PASSWORD');
	await e2e.unlock('password');
};

const loadedKeyOwner = () => (e2e.privateKey as unknown as { owner: string } | undefined)?.owner;

describe('E2ESession on a user switch with no logout', () => {
	let loggedInUser: string;

	beforeEach(async () => {
		jest.spyOn(e2e, 'onE2EEReady').mockResolvedValue(undefined);
		mockDecryptKey.mockImplementation(async (encrypted: string) => privateKeyOf(encrypted.replace('encrypted-private-key-of-', '')));
		rest.get.mockImplementation(async () => serverKeysOf(loggedInUser));

		await e2e.stopClient();
		stored.clear();

		// User A logged in on this browser before, so the client stored A's decrypted keys.
		loggedInUser = 'user-a';
		setStoredItem('publicKey', publicKeyOf('user-a'));
		setStoredItem('privateKey', privateKeyOf('user-a'));
	});

	afterEach(() => {
		Reflect.deleteProperty(navigator, 'locks');
		jest.restoreAllMocks();
		jest.clearAllMocks();
	});

	it('starts the second user with the private key of the second user, not the stored key of the first', async () => {
		await e2e.startClient('user-a');
		expect(e2e.getState()).toBe('READY');
		expect(loadedKeyOwner()).toBe('user-a');

		loggedInUser = 'user-b';
		await startWithPassword('user-b');

		expect(mockDecryptKey).toHaveBeenCalledWith(encryptedPrivateKeyOf('user-b'), 'password');
		expect(Rsa.importPrivateKey).toHaveBeenLastCalledWith(JSON.parse(privateKeyOf('user-b')));
		expect(loadedKeyOwner()).toBe('user-b');
		expect(e2e.publicKey).toBe(publicKeyOf('user-b'));
		expect(getStoredItem('privateKey')).toBe(privateKeyOf('user-b'));
		expect(e2e.getState()).toBe('READY');
	});

	it('drops the room clients of the first user', async () => {
		await e2e.startClient('user-a');
		(e2e as unknown as { instancesByRoomId: Record<string, unknown> }).instancesByRoomId = { room1: { owner: 'user-a' } };

		loggedInUser = 'user-b';
		await startWithPassword('user-b');

		expect((e2e as unknown as { instancesByRoomId: Record<string, unknown> }).instancesByRoomId).toEqual({});
	});

	it('does not show the saved E2EE password of the first user to the second user', async () => {
		await e2e.startClient('user-a');
		setStoredItem('randomPassword', 'password of user a');

		loggedInUser = 'user-b';
		await startWithPassword('user-b');

		expect(getStoredItem('randomPassword')).toBeNull();
		expect(e2e.getState()).toBe('READY');
	});

	it('keeps the keys of the second user when the start of the first user finishes after the switch', async () => {
		const keysOfUserA = deferred<ReturnType<typeof serverKeysOf>>();
		rest.get.mockImplementationOnce(() => keysOfUserA.promise);

		const startOfUserA = e2e.startClient('user-a');

		loggedInUser = 'user-b';
		await startWithPassword('user-b');
		keysOfUserA.resolve(serverKeysOf('user-a'));
		await startOfUserA;

		expect(loadedKeyOwner()).toBe('user-b');
		expect(getStoredItem('privateKey')).toBe(privateKeyOf('user-b'));
		expect(e2e.getState()).toBe('READY');
	});

	it('keeps the second user ready when the key request of the first user fails after the switch', async () => {
		const keysOfUserA = deferred<ReturnType<typeof serverKeysOf>>();
		rest.get.mockImplementationOnce(() => keysOfUserA.promise);

		const startOfUserA = e2e.startClient('user-a');

		loggedInUser = 'user-b';
		await startWithPassword('user-b');
		keysOfUserA.reject(new Error('network error'));

		await expect(startOfUserA).resolves.toBeUndefined();
		expect(loadedKeyOwner()).toBe('user-b');
		expect(e2e.getState()).toBe('READY');
	});

	it('gives the session to the newest start when a second start begins while the first one stops the previous user', async () => {
		await e2e.startClient('user-a');

		loggedInUser = 'user-c';
		const startOfUserB = e2e.startClient('user-b');
		const startOfUserC = e2e.startClient('user-c');
		await Promise.all([startOfUserB, startOfUserC]);
		await e2e.unlock('password');

		expect(e2e.getUserId()).toBe('user-c');
		expect(loadedKeyOwner()).toBe('user-c');
		expect(e2e.getState()).toBe('READY');
	});

	it('removes every E2EE item that it stored on logout, also the saved E2EE password', async () => {
		await e2e.startClient('user-a');
		setStoredItem('randomPassword', 'password of user a');

		await e2e.stopClient();

		expect(getStoredItem('publicKey')).toBeNull();
		expect(getStoredItem('privateKey')).toBeNull();
		expect(getStoredItem('randomPassword')).toBeNull();
	});

	it('keeps the keys of the second user when the key import of the first user ends after the switch', async () => {
		const importOfUserA = deferred<{ owner: string }>();
		(Rsa.importPrivateKey as jest.Mock).mockImplementationOnce(() => importOfUserA.promise);

		const startOfUserA = e2e.startClient('user-a');
		await untilCalled(Rsa.importPrivateKey as jest.Mock);

		loggedInUser = 'user-b';
		await startWithPassword('user-b');
		importOfUserA.resolve({ owner: 'user-a' });
		await startOfUserA;

		expect(loadedKeyOwner()).toBe('user-b');
		expect(getStoredItem('privateKey')).toBe(privateKeyOf('user-b'));
		expect(e2e.getState()).toBe('READY');
	});

	it('stores no key when the key import of a start ends after a logout', async () => {
		const importOfUserA = deferred<{ owner: string }>();
		(Rsa.importPrivateKey as jest.Mock).mockImplementationOnce(() => importOfUserA.promise);

		const startOfUserA = e2e.startClient('user-a');
		await untilCalled(Rsa.importPrivateKey as jest.Mock);

		await e2e.stopClient();
		importOfUserA.resolve({ owner: 'user-a' });
		await startOfUserA;

		expect(e2e.privateKey).toBeUndefined();
		expect(getStoredItem('publicKey')).toBeNull();
		expect(getStoredItem('privateKey')).toBeNull();
		expect(e2e.getState()).toBe('DISABLED');
	});

	it('does not stop the client when the same user starts it again', async () => {
		await e2e.startClient('user-a');
		const stopClient = jest.spyOn(e2e, 'stopClient');

		await e2e.startClient('user-a');

		expect(stopClient).not.toHaveBeenCalled();
		expect(loadedKeyOwner()).toBe('user-a');
	});

	it('stores nothing after a logout when a write of the ended session is still in progress', async () => {
		const write = deferred<void>();
		const { storage } = e2e.dependencies;
		const set = jest.spyOn(storage, 'set');
		set.mockImplementationOnce(async (_key, value) => {
			await write.promise;
			setStoredItem('publicKey', value);
		});

		const start = e2e.startClient('user-a');
		await untilCalled(set as unknown as jest.Mock);
		const stop = e2e.stopClient();
		write.resolve();
		await Promise.all([start, stop]);

		expect(set).toHaveBeenCalledTimes(1);
		expect(getStoredItem('publicKey')).toBeNull();
		expect(getStoredItem('privateKey')).toBeNull();
	});

	it('does not start another user when the keys of the previous one cannot be removed', async () => {
		await e2e.startClient('user-a');
		jest.spyOn(e2e.dependencies.storage, 'remove').mockRejectedValueOnce(new Error('storage'));

		await expect(e2e.startClient('user-b')).rejects.toThrow('storage');

		expect(e2e.privateKey).toBeUndefined();
		expect(e2e.getState()).toBe('DISABLED');

		// The keys of user A are still stored.
		setStoredItem('publicKey', publicKeyOf('user-a'));
		setStoredItem('privateKey', privateKeyOf('user-a'));
		loggedInUser = 'user-b';
		await startWithPassword('user-b');
		expect(loadedKeyOwner()).toBe('user-b');
	});

	it('reports an error when the stored keys cannot be read', async () => {
		jest.spyOn(e2e.dependencies.storage, 'get').mockRejectedValueOnce(new Error('storage'));

		await expect(e2e.startClient('user-a')).rejects.toThrow('storage');

		expect(e2e.getState()).toBe('ERROR');
	});

	it('does not change the password of the next user when the user switches meanwhile', async () => {
		await e2e.startClient('user-a');

		const change = e2e.changePassword('new password');
		void e2e.stopClient();

		await expect(change).rejects.toThrow('The session ended');
		expect(rest.post).not.toHaveBeenCalled();
	});

	it('reports an error when the stored private key cannot be loaded, and can start again', async () => {
		(Rsa.importPrivateKey as jest.Mock).mockRejectedValueOnce(new Error('malformed key'));
		await expect(e2e.startClient('user-a')).rejects.toThrow('malformed key');
		expect(e2e.getState()).toBe('ERROR');

		await e2e.startClient('user-a');

		expect(e2e.getState()).toBe('READY');
	});

	it('does not send the keys when the user logs out while they are being encrypted', async () => {
		await e2e.startClient('user-a');
		const encryption = deferred<object>();
		mockEncryptKey.mockReturnValueOnce(encryption.promise);

		const change = e2e.changePassword('new password');
		await untilCalled(mockEncryptKey);
		await e2e.stopClient();
		encryption.resolve({});

		await expect(change).rejects.toThrow('The session ended');
		expect(rest.post).not.toHaveBeenCalled();
	});

	it.each<[string, (pause: () => Promise<any>) => void]>([
		[
			'waits for another tab that creates the keys',
			(pause) =>
				Object.defineProperty(navigator, 'locks', {
					value: { request: (_name: string, create: () => Promise<void>) => pause().then(create) },
					configurable: true,
				}),
		],
		[
			'encrypts the new keys',
			(pause) => {
				rest.get.mockResolvedValueOnce({});
				mockEncryptKey.mockImplementationOnce(pause);
			},
		],
		[
			'reads the keys of the device that was first',
			(pause) => {
				rest.get.mockResolvedValueOnce({});
				rest.post.mockRejectedValueOnce(new Error('error-keys-already-set'));
				rest.get.mockImplementationOnce(pause);
			},
		],
	])('keeps the second user ready when the user switches while the first start of the first user %s', async (_, pauseAt) => {
		const paused = deferred<object>();
		const pause = jest.fn(() => paused.promise);
		rest.get.mockResolvedValueOnce({});
		pauseAt(pause);
		jest.spyOn(e2e, 'createAndLoadKeys').mockImplementation(async () => {
			setStoredItem('publicKey', publicKeyOf('user-a'));
			setStoredItem('privateKey', privateKeyOf('user-a'));
		});
		const firstStart = e2e.startClient('user-a');
		await untilCalled(pause);

		loggedInUser = 'user-b';
		await startWithPassword('user-b');
		paused.resolve({});
		await firstStart;

		expect(e2e.getState()).toBe('READY');
		expect(getStoredItem('privateKey')).toBe(privateKeyOf('user-b'));
	});

	it('is not ready when the new keys of the user could not be sent', async () => {
		(rest.get as jest.Mock).mockResolvedValue({});
		jest.spyOn(e2e, 'createAndLoadKeys').mockResolvedValue(undefined);
		jest.spyOn(e2e, 'createRandomPassword').mockResolvedValue('password');
		jest.spyOn(e2e as unknown as { persistKeys(): Promise<void> }, 'persistKeys').mockRejectedValue(new Error('network error'));

		await expect(e2e.startClient('user-a')).rejects.toThrow('network error');

		expect(e2e.getState()).toBe('ERROR');
		expect(e2e.onE2EEReady).not.toHaveBeenCalled();
	});

	it('starts again after a start that failed', async () => {
		rest.get.mockRejectedValueOnce(new Error('network error'));
		await expect(e2e.startClient('user-a')).rejects.toThrow('network error');
		expect(e2e.getState()).toBe('ERROR');

		await e2e.startClient('user-a');

		expect(e2e.getState()).toBe('READY');
		expect(loadedKeyOwner()).toBe('user-a');
	});

	it('keeps waiting for the password after a wrong one', async () => {
		stored.clear();
		await e2e.startClient('user-a');
		mockDecryptKey.mockRejectedValueOnce(new Error('wrong password'));

		await expect(e2e.unlock('wrong')).rejects.toThrow('wrong password');
		expect(e2e.getState()).toBe('ENTER_PASSWORD');

		await e2e.unlock('password');
		expect(e2e.getState()).toBe('READY');
		expect(loadedKeyOwner()).toBe('user-a');
	});

	it('loads the keys once when the password is submitted twice', async () => {
		stored.clear();
		await e2e.startClient('user-a');

		await Promise.all([e2e.unlock('password'), e2e.unlock('password')]);

		expect(Rsa.importPrivateKey).toHaveBeenCalledTimes(1);
		expect(e2e.onE2EEReady).toHaveBeenCalledTimes(1);
	});

	it('uses a stored private key of the account when its public key is not stored as the server has it', async () => {
		setStoredItem('publicKey', 'another text');

		await e2e.startClient('user-a');

		expect(e2e.getState()).toBe('READY');
		expect(loadedKeyOwner()).toBe('user-a');
		expect(e2e.publicKey).toBe(publicKeyOf('user-a'));
	});

	it('uses the public key of the server, not one left in storage', async () => {
		stored.clear();
		setStoredItem('publicKey', 'left over');
		await e2e.startClient('user-a');

		await e2e.unlock('password');

		expect(e2e.publicKey).toBe(publicKeyOf('user-a'));
	});

	it('loads no key when the user logs out while the password is being checked', async () => {
		stored.clear();
		await e2e.startClient('user-a');
		const decryption = deferred<string>();
		mockDecryptKey.mockReturnValueOnce(decryption.promise);

		const unlocking = e2e.unlock('password');
		await e2e.stopClient();
		decryption.resolve(privateKeyOf('user-a'));
		await expect(unlocking).resolves.toBe(false);

		expect(e2e.privateKey).toBeUndefined();
		expect(getStoredItem('privateKey')).toBeNull();
		expect(e2e.getState()).toBe('DISABLED');
	});
});
