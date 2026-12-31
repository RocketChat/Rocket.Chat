import type { IRoom, IUserE2EKey } from '@rocket.chat/core-typings';

import { mlkem1024 } from '../../__vectors__/vectors.json';
import { keyAlgorithms, wrapRoomKey } from './algoRouter';
import { createKemAlgorithm, mlkem1024 as mlkem1024Algorithm } from './crypto/mlkem1024';
import * as Rsa from './crypto/rsa';
import type { E2EDependencies, E2EStorageKey, E2ESubscription } from './dependencies';
import { Keychain } from './keychain';
import { E2EMemoryRecords } from './memoryRecords';
import type { E2ERoom } from './room';
import { E2ESession } from './session';

jest.mock('./crypto/rsa', () => ({
	...jest.requireActual('./crypto/rsa'),
	generate: jest.fn(async () => ({ publicKey: { n: 'user-a' }, privateKey: { n: 'user-a' } })),
	exportPublicKey: jest.fn(async (key: object) => key),
	exportPrivateKey: jest.fn(async (key: object) => ({ ...key, d: 'secret' })),
	importPrivateKey: jest.fn(async (jwk: object) => jwk),
}));

const POST_QUANTUM_KEY_TYPE = 'mlkem1024';

const userId = 'user-a';
const password = 'the E2EE password';
const publicKey = JSON.stringify({ n: 'user-a' });
const privateKey = JSON.stringify({ n: 'user-a', d: 'secret' });

const keychain = new Keychain(userId);
const encryptWith = async (key: string, keyPassword: string) => JSON.stringify(await keychain.encryptKey(key, keyPassword));

const keyOfType = (type: string, keys: IUserE2EKey[] = []) => keys.find((key) => key.type === type);

const generateKey = async (type: string) => {
	const userKey = await keyAlgorithms.get(type)?.generateUserKey?.();
	if (!userKey) {
		throw new Error(`No algorithm generates a key of the type ${type}`);
	}
	return userKey;
};

const createKeyOnAnotherDevice = async (keyPassword = password, type = POST_QUANTUM_KEY_TYPE) => {
	const { public_key, private_key: secretKey } = await generateKey(type);
	const key: IUserE2EKey = {
		type,
		public_key,
		private_key: await encryptWith(secretKey, keyPassword),
	};
	return { key, secretKey };
};

describe('E2ESession and the keys of the user', () => {
	let server: { public_key?: string; private_key?: string; keys?: IUserE2EKey[] };
	let stored: Map<E2EStorageKey, string>;
	let records: E2EMemoryRecords;
	let postQuantumEnabled: boolean;
	const rest = { get: jest.fn(), post: jest.fn() };
	const sessions: E2ESession[] = [];

	const createSession = (dependencies: Partial<E2EDependencies> = {}) => {
		const session = new E2ESession({
			rest: rest as any,
			storage: {
				get: async (key) => stored.get(key) ?? null,
				set: async (key, value) => void stored.set(key, value),
				remove: async (key) => void stored.delete(key),
			},
			records,
			supportsRoomType: () => true,
			describeFailure: (failure) => failure,
			isPostQuantumEnabled: () => postQuantumEnabled,
			...dependencies,
		});
		jest.spyOn(session, 'onE2EEReady').mockResolvedValue(undefined);
		sessions.push(session);
		return session;
	};

	const startWithPassword = async (session = createSession()) => {
		await session.startClient(userId);
		expect(session.getState()).toBe('ENTER_PASSWORD');
		await session.unlock(password);
		return session;
	};

	const storedPostQuantumKey = (): IUserE2EKey | undefined => JSON.parse(stored.get('keys') ?? '[]')[0];
	const requestsTo = (endpoint: string) => rest.post.mock.calls.filter(([path]) => path === endpoint);

	beforeEach(async () => {
		stored = new Map();
		records = new E2EMemoryRecords();
		postQuantumEnabled = true;
		server = { keys: [{ type: Rsa.KEY_TYPE, public_key: publicKey, private_key: await encryptWith(privateKey, password) }] };

		rest.get.mockImplementation(async () => server);
		rest.post.mockImplementation(async (endpoint: string, body: IUserE2EKey & { keys?: IUserE2EKey[] }) => {
			if (endpoint === '/v1/e2e.addUserKey') {
				server.keys = keyOfType(body.type, server.keys) ? server.keys : [...(server.keys ?? []), body];
				return { key: keyOfType(body.type, server.keys) };
			}
			if (endpoint === '/v1/e2e.setUserPublicAndPrivateKeys') {
				const { public_key, private_key, keys = [{ type: Rsa.KEY_TYPE, public_key, private_key }] } = body;
				server.keys = [...keys, ...(server.keys ?? []).filter(({ type }) => !keyOfType(type, keys))];
			}
			return {};
		});
	});

	afterEach(async () => {
		await Promise.all(sessions.splice(0).map((session) => session.stopClient()));
		jest.clearAllMocks();
	});

	it('creates the key when the user enters the password, and sends it protected with the password', async () => {
		const session = await startWithPassword();

		const key = keyOfType(POST_QUANTUM_KEY_TYPE, server.keys);
		const secretKey = await keychain.decryptKey(key?.private_key ?? '', password);
		expect(storedPostQuantumKey()).toEqual({ ...key, private_key: secretKey });
		expect(session.getOwnKeys()[0]).toEqual({ type: POST_QUANTUM_KEY_TYPE, publicKey: key?.public_key });
		expect(session.privateKeys.keys).toEqual([{ ...key, private_key: secretKey }]);
		expect(session.getState()).toBe('READY');
	});

	it.each([
		['asks a user who is already logged in for the password', true, true, true],
		['asks for no password when the setting is off', false, true, false],
		['asks for no password when this device has no native ML-KEM', true, false, false],
	])('%s', async (_, enabled, supported, expected) => {
		const isSupported = jest.spyOn(mlkem1024Algorithm, 'isSupported').mockReturnValue(supported);
		stored.set('publicKey', publicKey).set('privateKey', privateKey);
		postQuantumEnabled = enabled;
		const session = createSession();

		await session.startClient(userId);
		expect(session.getState()).toBe('READY');
		expect(session.needsPasswordForNewKey()).toBe(expected);

		await session.unlock(password);
		expect(session.needsPasswordForNewKey()).toBe(false);
		isSupported.mockRestore();
	});

	it('loads the key that another device created, and creates none', async () => {
		const { key, secretKey } = await createKeyOnAnotherDevice();
		server.keys?.push(key);

		await startWithPassword();

		expect(storedPostQuantumKey()).toEqual({ ...key, private_key: secretKey });
		expect(requestsTo('/v1/e2e.addUserKey')).toHaveLength(0);
	});

	it('keeps the key of the device that sent its key first', async () => {
		const { key, secretKey } = await createKeyOnAnotherDevice();
		rest.post.mockImplementation(async () => ({ key }));

		await startWithPassword();

		expect(storedPostQuantumKey()).toEqual({ ...key, private_key: secretKey });
	});

	it('loads the stored key in the next session', async () => {
		const first = await startWithPassword();
		const postQuantumPublicKey = first.getPublicKey(POST_QUANTUM_KEY_TYPE);
		first.closeClient();
		expect(first.getPublicKey(POST_QUANTUM_KEY_TYPE)).toBeUndefined();

		const next = createSession();
		await next.startClient(userId);

		expect(next.getState()).toBe('READY');
		expect(next.getPublicKey(POST_QUANTUM_KEY_TYPE)).toBe(postQuantumPublicKey);
	});

	it('starts without the key when the password does not open it', async () => {
		server.keys?.push((await createKeyOnAnotherDevice('an older password')).key);

		const session = await startWithPassword();

		expect(session.getOwnKeys()[0]).toEqual({ type: Rsa.KEY_TYPE, publicKey: session.publicKey });
		expect(stored.get('privateKey')).toBe(privateKey);
		expect(session.getState()).toBe('READY');
	});

	it('unlocks with the RSA key when the server refuses the new key', async () => {
		rest.post.mockRejectedValueOnce(new Error('Not found'));

		const session = await startWithPassword();

		expect(session.getState()).toBe('READY');
		expect(session.getOwnKeys()[0]).toEqual({ type: Rsa.KEY_TYPE, publicKey });
	});

	it('protects both keys with the new password on a password change', async () => {
		const session = await startWithPassword();

		await session.changePassword('the new password');

		expect(await keychain.decryptKey(keyOfType(Rsa.KEY_TYPE, server.keys)?.private_key ?? '', 'the new password')).toBe(privateKey);
		expect(await keychain.decryptKey(keyOfType(POST_QUANTUM_KEY_TYPE, server.keys)?.private_key ?? '', 'the new password')).toBe(
			storedPostQuantumKey()?.private_key,
		);
	});

	it.each([
		['this device', (session: E2ESession) => session.changePassword('the new password')],
		[
			'another device',
			async () => {
				server.keys = [{ type: Rsa.KEY_TYPE, public_key: publicKey, private_key: await encryptWith(privateKey, 'the new password') }];
			},
		],
	])('creates the key with the new password after a password change on %s', async (_, changePassword) => {
		stored.set('publicKey', publicKey).set('privateKey', privateKey);
		const session = createSession();
		await session.startClient(userId);
		await changePassword(session);

		await expect(session.unlock(password)).rejects.toThrow();
		await session.unlock('the new password');

		const key = keyOfType(POST_QUANTUM_KEY_TYPE, server.keys);
		await expect(keychain.decryptKey(key?.private_key ?? '', 'the new password')).resolves.toBe(storedPostQuantumKey()?.private_key);
	});

	it('removes the key from the device on a logout', async () => {
		const session = await startWithPassword();

		await session.stopClient();

		expect(stored.size).toBe(0);
		expect(session.getPublicKey(POST_QUANTUM_KEY_TYPE)).toBeUndefined();
	});

	it('forgets the key when the user logs out while it is created', async () => {
		const session = createSession();
		await session.startClient(userId);
		rest.post.mockImplementationOnce(async (_endpoint: string, key: IUserE2EKey) => {
			await session.stopClient();
			return { key };
		});

		await session.unlock(password);

		expect(session.getPublicKey(POST_QUANTUM_KEY_TYPE)).toBeUndefined();
	});

	it('forgets the key when the session ends while it is read from the device', async () => {
		(await startWithPassword()).closeClient();
		const session = createSession({
			storage: {
				get: async (key) => {
					if (key === 'keys') {
						session.closeClient();
					}
					return stored.get(key) ?? null;
				},
				set: async () => undefined,
				remove: async () => undefined,
			},
		});

		await session.startClient(userId);

		expect(session.getPublicKey(POST_QUANTUM_KEY_TYPE)).toBeUndefined();
	});

	it('stays off when a new user logs out while the key is created', async () => {
		server = {};
		const session = createSession();
		const respond = rest.post.getMockImplementation();
		rest.post.mockImplementation(async (endpoint: string, body: IUserE2EKey) => {
			if (endpoint === '/v1/e2e.addUserKey') {
				await session.stopClient();
			}
			return respond?.(endpoint, body);
		});

		await session.startClient(userId);

		expect(requestsTo('/v1/e2e.addUserKey')).toHaveLength(1);
		expect(session.getState()).toBe('DISABLED');
	});

	it('sends no key when the user logs out while it is encrypted', async () => {
		const session = createSession();
		await session.startClient(userId);
		jest.spyOn(session['keychain'], 'encryptKey').mockImplementationOnce(async (key, keyPassword) => {
			await session.stopClient();
			return keychain.encryptKey(key, keyPassword);
		});

		await session.unlock(password);

		expect(requestsTo('/v1/e2e.addUserKey')).toHaveLength(0);
	});

	it('has both keys of a new user, protected with the generated password, before it is ready', async () => {
		server = {};
		const session = createSession();
		const keysWhenReady: (string | undefined)[] = [];
		session.on('READY', () => keysWhenReady.push(session.getPublicKey(POST_QUANTUM_KEY_TYPE)));

		await session.startClient(userId);

		const generatedPassword = stored.get('randomPassword') ?? '';
		expect(await keychain.decryptKey(keyOfType(Rsa.KEY_TYPE, server.keys)?.private_key ?? '', generatedPassword)).toBe(privateKey);
		expect(await keychain.decryptKey(keyOfType(POST_QUANTUM_KEY_TYPE, server.keys)?.private_key ?? '', generatedPassword)).toBe(
			storedPostQuantumKey()?.private_key,
		);
		expect(keysWhenReady).toEqual([storedPostQuantumKey()?.public_key]);
	});

	it('creates the key when the setting is off if a room already uses it, and keeps RSA for new room keys', async () => {
		postQuantumEnabled = false;
		records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId: `${POST_QUANTUM_KEY_TYPE}.key-id` } as IRoom);
		records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p' } as E2ESubscription);

		const session = await startWithPassword();

		expect(session.isUserKeyMissing(POST_QUANTUM_KEY_TYPE)).toBe(false);
		expect(session.getOwnKeys()).toEqual([{ type: Rsa.KEY_TYPE, publicKey }]);
	});

	it('creates no key when the setting is off and no room uses it', async () => {
		postQuantumEnabled = false;
		records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId: 'key-id' } as IRoom);
		records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p' } as E2ESubscription);

		await startWithPassword();

		expect(requestsTo('/v1/e2e.addUserKey')).toHaveLength(0);
	});

	it('creates no key when the setting is off with a server that has no list of keys', async () => {
		server = { public_key: publicKey, private_key: await encryptWith(privateKey, password) };
		postQuantumEnabled = false;

		const session = await startWithPassword();
		await session.changePassword('the new password');

		expect(session.getState()).toBe('READY');
		expect(session.getOwnKeys()[0]).toEqual({ type: Rsa.KEY_TYPE, publicKey });
		expect(requestsTo('/v1/e2e.addUserKey')).toHaveLength(0);
		expect(requestsTo('/v1/e2e.setUserPublicAndPrivateKeys')).toEqual([
			[expect.any(String), { public_key: publicKey, private_key: expect.any(String), force: true }],
		]);
	});

	describe('with one more algorithm', () => {
		const otherType = 'other1024';

		beforeEach(() => keyAlgorithms.set(otherType, createKemAlgorithm(otherType, 'ML-KEM-1024')));

		afterEach(() => keyAlgorithms.delete(otherType));

		it('adds a key of the new type to a user who has a key of another type, and uses it for new room keys', async () => {
			const { key, secretKey } = await createKeyOnAnotherDevice();
			server.keys?.push(key);

			const session = await startWithPassword();

			expect(server.keys?.map(({ type }) => type)).toEqual([Rsa.KEY_TYPE, POST_QUANTUM_KEY_TYPE, otherType]);
			expect(session.getOwnKeys()).toEqual([
				{ type: otherType, publicKey: keyOfType(otherType, server.keys)?.public_key },
				{ type: POST_QUANTUM_KEY_TYPE, publicKey: key.public_key },
				{ type: Rsa.KEY_TYPE, publicKey: session.publicKey },
			]);
			expect(keyOfType(POST_QUANTUM_KEY_TYPE, JSON.parse(stored.get('keys') ?? '[]'))?.private_key).toBe(secretKey);
		});

		it('protects the keys of every type with the new password, even of a type that this client does not know', async () => {
			server.keys?.push((await createKeyOnAnotherDevice()).key, {
				type: 'future',
				public_key: 'future-public-key',
				private_key: await encryptWith('future-private-key', password),
			});
			const session = await startWithPassword();

			await session.changePassword('the new password');

			const types = [Rsa.KEY_TYPE, POST_QUANTUM_KEY_TYPE, 'future', otherType];
			expect(server.keys?.map(({ type }) => type)).toEqual(types);
			for (const { private_key } of server.keys ?? []) {
				await expect(keychain.decryptKey(private_key, 'the new password')).resolves.toEqual(expect.any(String));
			}
			expect(session.isUserKeyMissing('future')).toBe(true);
		});

		it('loads the other keys when the password does not open one of them', async () => {
			server.keys?.push(
				(await createKeyOnAnotherDevice('an older password')).key,
				(await createKeyOnAnotherDevice(password, otherType)).key,
			);

			const session = await startWithPassword();

			expect(session.getPublicKey(POST_QUANTUM_KEY_TYPE)).toBeUndefined();
			expect(session.getOwnKeys()[0].type).toBe(otherType);
		});
	});

	describe('with a room', () => {
		const withRoom = (session: E2ESession, room: Partial<E2ERoom>) =>
			jest.spyOn(session, 'getInstanceByRoomId').mockResolvedValue(room as E2ERoom);

		describe.each([
			['when it arrives', (session: E2ESession, subscription: E2ESubscription) => session.onSubscriptionChanged(subscription)],
			['when the session starts', (session: E2ESession) => session.handleAsyncE2EESuggestedKey()],
		])('and a suggested key that does not open, %s', (_, handle) => {
			it.each([
				['leaves it on the server if only another device can open it', mlkem1024.prefixed, 0],
				['refuses it if the user has a key of its type', 'rsa-room-key', 1],
			])('%s', async (_, E2ESuggestedKey, refusals) => {
				const session = createSession();
				withRoom(session, {
					importSuggestedKey: async () => false,
					resume: jest.fn(),
					isSupportedRoomType: () => false,
					disable: jest.fn(),
				});
				const subscription = { _id: 'subscription-1', rid: 'room-1', encrypted: true, E2ESuggestedKey } as E2ESubscription;
				records.setSubscriptions(subscription);

				await handle(session, subscription);

				expect(requestsTo('/v1/e2e.rejectSuggestedGroupKey')).toHaveLength(refusals);
			});
		});

		it('leaves the suggested key on the server when this device has no native ML-KEM', async () => {
			server.keys?.push((await createKeyOnAnotherDevice()).key);
			const session = await startWithPassword();
			withRoom(session, { importSuggestedKey: async () => false, resume: jest.fn(), isSupportedRoomType: () => false, disable: jest.fn() });
			const isSupported = jest.spyOn(mlkem1024Algorithm, 'isSupported').mockReturnValue(false);

			await session.onSubscriptionChanged({ rid: 'room-1', encrypted: true, E2ESuggestedKey: mlkem1024.prefixed } as E2ESubscription);

			expect(requestsTo('/v1/e2e.rejectSuggestedGroupKey')).toHaveLength(0);
			isSupported.mockRestore();
		});

		it('opens a waiting room when the password loads the key that its room key needs, even with the setting off', async () => {
			postQuantumEnabled = false;
			const { key } = await createKeyOnAnotherDevice();
			server.keys?.push(key);
			const E2EKey = await wrapRoomKey(POST_QUANTUM_KEY_TYPE, key.public_key, mlkem1024.keyId, mlkem1024.plaintext);
			records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId: mlkem1024.keyId } as IRoom);
			records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', encrypted: true, E2EKey } as E2ESubscription);
			stored.set('publicKey', publicKey).set('privateKey', privateKey);
			const session = createSession();
			(session.onE2EEReady as jest.Mock).mockRestore();
			await session.startClient(userId);
			const room = await session.getInstanceByRoomId('room-1');
			await new Promise((resolve) => setTimeout(resolve, 0));
			expect(room?.getState()).toBe('WAITING_USER_KEY');
			const received = jest.spyOn(room as E2ERoom, 'importGroupKey').mockResolvedValue(true);

			await session.unlock(password);

			expect(received).toHaveBeenCalledWith(E2EKey);
		});

		const openRoomWithoutKey = async (e2eKeyId: string) => {
			records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId } as IRoom);
			records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', encrypted: true } as E2ESubscription);
			stored.set('publicKey', publicKey).set('privateKey', privateKey);
			const session = createSession();
			(session.onE2EEReady as jest.Mock).mockRestore();
			await session.startClient(userId);
			const room = (await session.getInstanceByRoomId('room-1')) as E2ERoom;
			await new Promise((resolve) => setTimeout(resolve, 0));
			return { session, room };
		};

		it.each([
			['the RSA key, which the user has', true, 'room-key', 'WAITING_KEYS'],
			['a post-quantum key, which the user misses', false, mlkem1024.keyId, 'WAITING_USER_KEY'],
		])('tells what a room without a key waits for when it needs %s', async (_, enabled, e2eKeyId, state) => {
			postQuantumEnabled = enabled;

			const { room } = await openRoomWithoutKey(e2eKeyId);

			expect(room.getState()).toBe(state);
		});

		it('tells a room without a key that the user no longer misses their own key after the password', async () => {
			const { session, room } = await openRoomWithoutKey(mlkem1024.keyId);
			expect(room.getState()).toBe('WAITING_USER_KEY');
			const states: unknown[] = [];
			room.onStateChange(() => states.push(room.getState()));

			await session.unlock(password);

			expect(states.at(-1)).toBe('WAITING_KEYS');
		});

		it('asks again about members that it cannot serve only after the queue of the room changes', async () => {
			const session = await startWithPassword();
			jest.useFakeTimers();
			const queueMemberAt = (ts: Date) =>
				records.setRooms({ _id: 'room-1', encrypted: true, usersWaitingForE2EKeys: [{ userId: 'member', ts }] } as IRoom);
			withRoom(session, {
				hasSessionKey: () => true,
				isReady: () => true,
				encryptGroupKeyForParticipantsWaitingForTheKeys: async () => undefined,
			});
			rest.get.mockClear().mockResolvedValue({ usersWaitingForE2EKeys: { 'room-1': [{ _id: 'member' }] } });
			queueMemberAt(new Date(1));

			await session.initiateKeyDistribution();
			await jest.advanceTimersByTimeAsync(30_000);
			expect(rest.get).toHaveBeenCalledTimes(1);

			queueMemberAt(new Date(2));
			await jest.advanceTimersByTimeAsync(30_000);
			expect(rest.get).toHaveBeenCalledTimes(2);
			jest.useRealTimers();
		});

		it('gives the room key to a waiting member when the room becomes ready', async () => {
			const session = await startWithPassword();
			jest.useFakeTimers();
			const suggestedKeys = [{ _id: 'member', key: 'room-key', oldKeys: undefined }];
			const encryptGroupKeyForParticipantsWaitingForTheKeys = jest.fn<Promise<typeof suggestedKeys | undefined>, []>(async () => undefined);
			withRoom(session, { hasSessionKey: () => true, isReady: () => false, encryptGroupKeyForParticipantsWaitingForTheKeys });
			rest.get.mockResolvedValue({ usersWaitingForE2EKeys: { 'room-1': [{ _id: 'member' }] } });
			records.setRooms({ _id: 'room-1', encrypted: true, usersWaitingForE2EKeys: [{ userId: 'member', ts: new Date(1) }] } as IRoom);
			await session.initiateKeyDistribution();

			encryptGroupKeyForParticipantsWaitingForTheKeys.mockResolvedValue(suggestedKeys);
			await jest.advanceTimersByTimeAsync(10_000);

			expect(requestsTo('/v1/e2e.provideUsersSuggestedGroupKeys')).toEqual([
				[expect.any(String), { usersSuggestedGroupKeys: { 'room-1': suggestedKeys } }],
			]);
			jest.useRealTimers();
		});
	});
});
