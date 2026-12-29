import type { IRoom, IUserE2EKey } from '@rocket.chat/core-typings';

import { xwing } from '../../__vectors__/vectors.json';
import { Base64 } from './base64';
import * as Rsa from './crypto/rsa';
import * as Xwing from './crypto/xwing';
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

const userId = 'user-a';
const password = 'the E2EE password';
const publicKey = JSON.stringify({ n: 'user-a' });
const privateKey = JSON.stringify({ n: 'user-a', d: 'secret' });

const keychain = new Keychain(userId);
const encryptWith = async (key: string, keyPassword: string) => JSON.stringify(await keychain.encryptKey(key, keyPassword));

const keyOfType = (type: string, keys: IUserE2EKey[] = []) => keys.find((key) => key.type === type);

const createKeyOnAnotherDevice = async (keyPassword = password) => {
	const pair = Xwing.generate();
	const secretKey = Base64.encode(pair.secretKey);
	const key: IUserE2EKey = {
		type: Xwing.KEY_TYPE,
		public_key: Base64.encode(pair.publicKey),
		private_key: await encryptWith(secretKey, keyPassword),
	};
	return { key, secretKey };
};

describe('E2ESession and the post-quantum key of the user', () => {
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
			getRoomKeyType: () => (postQuantumEnabled ? Xwing.KEY_TYPE : Rsa.KEY_TYPE),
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

		const key = keyOfType(Xwing.KEY_TYPE, server.keys);
		const secretKey = await keychain.decryptKey(key?.private_key ?? '', password);
		expect(storedPostQuantumKey()).toEqual({ ...key, private_key: secretKey });
		expect(session.getOwnKey()).toEqual({ type: Xwing.KEY_TYPE, publicKey: key?.public_key });
		expect(session.privateKeys.xwing).toEqual(Base64.decode(secretKey));
		expect(session.getState()).toBe('READY');
	});

	it('loads the key that another device created, and creates none', async () => {
		const { key, secretKey } = await createKeyOnAnotherDevice();
		server.keys?.push(key);

		await startWithPassword();

		expect(storedPostQuantumKey()).toEqual({ ...key, private_key: secretKey });
		expect(requestsTo('/v1/e2e.addUserKey')).toHaveLength(0);
	});

	it('tells that the user misses the key of the type of the new room keys', async () => {
		const locked = createSession();
		await locked.startClient(userId);
		expect(locked.isUserKeyMissing()).toBe(true);
		expect((await startWithPassword()).isUserKeyMissing()).toBe(false);

		postQuantumEnabled = false;
		expect(locked.isUserKeyMissing()).toBe(false);
		expect(locked.isUserKeyMissing(xwing.prefixed)).toBe(true);
	});

	it('keeps the key of the device that sent its key first', async () => {
		const { key, secretKey } = await createKeyOnAnotherDevice();
		rest.post.mockImplementation(async () => ({ key }));

		await startWithPassword();

		expect(storedPostQuantumKey()).toEqual({ ...key, private_key: secretKey });
	});

	it('loads the stored key in the next session', async () => {
		const first = await startWithPassword();
		const postQuantumPublicKey = first.getPublicKey(Xwing.KEY_TYPE);
		first.closeClient();
		expect(first.getPublicKey(Xwing.KEY_TYPE)).toBeUndefined();

		const next = createSession();
		await next.startClient(userId);

		expect(next.getState()).toBe('READY');
		expect(next.getPublicKey(Xwing.KEY_TYPE)).toBe(postQuantumPublicKey);
	});

	it('starts without the key when the password does not open it', async () => {
		server.keys?.push((await createKeyOnAnotherDevice('an older password')).key);

		const session = await startWithPassword();

		expect(session.getOwnKey()).toEqual({ type: Rsa.KEY_TYPE, publicKey: session.publicKey });
		expect(stored.get('privateKey')).toBe(privateKey);
		expect(session.getState()).toBe('READY');
	});

	it('protects both keys with the new password on a password change', async () => {
		const session = await startWithPassword();

		await session.changePassword('the new password');

		expect(await keychain.decryptKey(keyOfType(Rsa.KEY_TYPE, server.keys)?.private_key ?? '', 'the new password')).toBe(privateKey);
		expect(await keychain.decryptKey(keyOfType(Xwing.KEY_TYPE, server.keys)?.private_key ?? '', 'the new password')).toBe(
			storedPostQuantumKey()?.private_key,
		);
	});

	it('removes the key from the device on a logout', async () => {
		const session = await startWithPassword();

		await session.stopClient();

		expect(stored.size).toBe(0);
		expect(session.getPublicKey(Xwing.KEY_TYPE)).toBeUndefined();
	});

	it('forgets the key when the user logs out while it is created', async () => {
		const session = createSession();
		await session.startClient(userId);
		rest.post.mockImplementationOnce(async (_endpoint: string, key: IUserE2EKey) => {
			await session.stopClient();
			return { key };
		});

		await session.unlock(password);

		expect(session.getPublicKey(Xwing.KEY_TYPE)).toBeUndefined();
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
		session.on('READY', () => keysWhenReady.push(session.getPublicKey(Xwing.KEY_TYPE)));

		await session.startClient(userId);

		const generatedPassword = stored.get('randomPassword') ?? '';
		expect(await keychain.decryptKey(keyOfType(Rsa.KEY_TYPE, server.keys)?.private_key ?? '', generatedPassword)).toBe(privateKey);
		expect(await keychain.decryptKey(keyOfType(Xwing.KEY_TYPE, server.keys)?.private_key ?? '', generatedPassword)).toBe(
			storedPostQuantumKey()?.private_key,
		);
		expect(keysWhenReady).toEqual([storedPostQuantumKey()?.public_key]);
	});

	it('creates no key when the setting is off, and works with a server that has no list of keys', async () => {
		server = { public_key: publicKey, private_key: await encryptWith(privateKey, password) };
		postQuantumEnabled = false;

		const session = await startWithPassword();
		await session.changePassword('the new password');

		expect(session.getState()).toBe('READY');
		expect(session.getOwnKey()).toEqual({ type: Rsa.KEY_TYPE, publicKey });
		expect(requestsTo('/v1/e2e.addUserKey')).toHaveLength(0);
		expect(requestsTo('/v1/e2e.setUserPublicAndPrivateKeys')).toEqual([
			[expect.any(String), { public_key: publicKey, private_key: expect.any(String), force: true }],
		]);
	});

	describe('with a room', () => {
		const withRoom = (session: E2ESession, room: Partial<E2ERoom>) =>
			jest.spyOn(session, 'getInstanceByRoomId').mockResolvedValue(room as E2ERoom);

		it.each([
			['when it arrives', (session: E2ESession, subscription: E2ESubscription) => session.onSubscriptionChanged(subscription)],
			['when the session starts', (session: E2ESession) => session.handleAsyncE2EESuggestedKey()],
		])('leaves a suggested key that only another device can open on the server %s', async (_, handle) => {
			const session = createSession();
			withRoom(session, { importSuggestedKey: async () => false, resume: jest.fn(), isSupportedRoomType: () => false, disable: jest.fn() });

			const subscription = { _id: 'subscription-1', rid: 'room-1', encrypted: true, E2ESuggestedKey: xwing.prefixed } as E2ESubscription;
			records.setSubscriptions(subscription);

			await handle(session, subscription);

			expect(requestsTo('/v1/e2e.rejectSuggestedGroupKey')).toHaveLength(0);
		});

		it('opens a waiting room when the password loads the key that its room key needs, even with the setting off', async () => {
			postQuantumEnabled = false;
			const { key } = await createKeyOnAnotherDevice();
			server.keys?.push(key);
			const E2EKey = Xwing.PrefixedKey.encode([
				'room-key',
				await Xwing.encrypt(Base64.decode(key.public_key), new TextEncoder().encode(xwing.plaintext)),
			]);
			records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId: 'room-key' } as IRoom);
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

		it('tells a room without a key that the user no longer misses their own key after the password', async () => {
			records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId: 'room-key' } as IRoom);
			records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', encrypted: true } as E2ESubscription);
			stored.set('publicKey', publicKey).set('privateKey', privateKey);
			const session = createSession();
			(session.onE2EEReady as jest.Mock).mockRestore();
			await session.startClient(userId);
			const room = (await session.getInstanceByRoomId('room-1')) as E2ERoom;
			await new Promise((resolve) => setTimeout(resolve, 0));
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
	});
});
