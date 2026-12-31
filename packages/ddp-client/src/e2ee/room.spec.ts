import type { IRoom } from '@rocket.chat/core-typings';

import { mlkem1024 } from '../../__vectors__/vectors.json';
import { keyAlgorithms, unwrapRoomKey } from './algoRouter';
import { Binary } from './binary';
import { createKemAlgorithm, mlkem1024 as mlkem1024Algorithm } from './crypto/mlkem1024';
import * as Rsa from './crypto/rsa';
import type { E2ESubscription } from './dependencies';
import { createSilentLogger } from './logger';
import { E2EMemoryRecords } from './memoryRecords';
import { PrefixedBase64 } from './prefixed';
import { E2ERoom } from './room';
import { RoomCipher } from './roomCipher';
import type { E2ESession } from './session';

const POST_QUANTUM_KEY_TYPE = 'mlkem1024';

const rest = { get: jest.fn(), post: jest.fn() };

class FakeResponse {
	constructor(private readonly body: unknown) {}

	clone() {
		return this;
	}

	async json() {
		return this.body;
	}
}
// jsdom has no `Response`.
Object.assign(globalThis, { Response: FakeResponse });

const createKeyFor = async (publicKey: string) => {
	const cipher = new RoomCipher({ getPrivateKeys: () => ({}) });
	const keyID = await cipher.createKey();
	return { keyID, E2EKey: await cipher.wrapKeyFor(publicKey) };
};

const createUserKey = async () => {
	const { publicKey, privateKey } = await Rsa.generate();
	return { privateKey, publicKey: JSON.stringify(await Rsa.exportPublicKey(publicKey)) };
};

const keyAlreadyExists = { success: false, errorType: 'error-room-e2e-key-already-exists' };
const keyTypeNotAllowed = { success: false, errorType: 'error-room-key-type-not-allowed' };

const member = (_id: string, ...keys: { type: string; public_key: string }[]) => ({ _id, keys });
const postQuantumKey = { type: POST_QUANTUM_KEY_TYPE, public_key: mlkem1024.publicKey };
const postQuantumPrivateKeys = { keys: [{ type: POST_QUANTUM_KEY_TYPE, private_key: mlkem1024.secretKey }] };

const setup = async (subscription: Partial<E2ESubscription> = {}) => {
	const { publicKey, privateKey } = await createUserKey();
	const rsaKey = { type: Rsa.KEY_TYPE, public_key: publicKey };

	const records = new E2EMemoryRecords();
	const store = (e2eKeyId?: string, subscription: Partial<E2ESubscription> = {}) => {
		records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId } as IRoom);
		records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', ...subscription } as E2ESubscription);
	};
	store(undefined, subscription);

	const session = {
		dependencies: { rest: rest as any, records, supportsRoomType: () => true, describeFailure: (failure: string) => failure } as any,
		isReady: jest.fn(() => false),
		isUserKeyMissing: () => false,
		privateKeys: { rsa: privateKey, ...postQuantumPrivateKeys },
		getOwnKeys: (): ReturnType<E2ESession['getOwnKeys']> => [
			{ type: POST_QUANTUM_KEY_TYPE, publicKey: postQuantumKey.public_key },
			{ type: Rsa.KEY_TYPE, publicKey },
		],
		requestSubscriptionKeys: jest.fn(async () => undefined),
		roomLog: createSilentLogger(),
		startDecrypt: () => () => undefined,
	};
	const room = new E2ERoom('user-1', { _id: 'room-1', t: 'p', encrypted: true } as IRoom, session);

	const openRsa = async (key: string) => Binary.encode((await Rsa.decrypt(privateKey, PrefixedBase64.decode(key)[1])).buffer);
	return { room, cipher: room['cipher'], session, records, store, rsaKey, openRsa };
};

const openPostQuantum = (key: string) => unwrapRoomKey(key, postQuantumPrivateKeys);

const postedBody = (endpoint: string) => rest.post.mock.calls.find(([path]) => path === endpoint)?.[1];
const suggestedKeys = () => postedBody('/v1/e2e.provideUsersSuggestedGroupKeys')?.usersSuggestedGroupKeys['room-1'];
const membersWithoutKey = (...members: ReturnType<typeof member>[]) =>
	rest.get.mockResolvedValue({ users: members.map(({ _id, keys }) => ({ _id, e2e: { keys } })) });

beforeEach(() => {
	jest.resetAllMocks();
	rest.post.mockResolvedValue({});
	membersWithoutKey();
});

afterEach(() => jest.restoreAllMocks());

describe('E2ERoom.createGroupKey', () => {
	it('gives a new post-quantum room key to the creator, and to the members who can open it', async () => {
		const { room, cipher, rsaKey } = await setup();
		membersWithoutKey(member('with-key', rsaKey, postQuantumKey), member('without-key', rsaKey));

		await expect(room.createGroupKey()).resolves.toBe(true);

		expect(await openPostQuantum(postedBody('/v1/e2e.updateGroupKey').key)).toBe(cipher.exportedKey);
		expect(suggestedKeys()).toEqual([expect.objectContaining({ _id: 'with-key' })]);
		expect(await openPostQuantum(suggestedKeys()[0].key)).toBe(cipher.exportedKey);
	});

	it('gives an RSA room key to everyone when the setting is off, even with a post-quantum key', async () => {
		const { room, cipher, session, rsaKey, openRsa } = await setup();
		session.getOwnKeys = () => [{ type: Rsa.KEY_TYPE, publicKey: rsaKey.public_key }];
		membersWithoutKey(member('with-both-keys', rsaKey, postQuantumKey), member('with-rsa-key', rsaKey));

		await room.createGroupKey();

		expect(suggestedKeys()).toHaveLength(2);
		for (const { key } of [postedBody('/v1/e2e.updateGroupKey'), ...suggestedKeys()]) {
			expect(await openRsa(key)).toBe(cipher.exportedKey);
		}
	});

	it('gives an RSA room key to everyone when the server refuses the post-quantum one', async () => {
		const { room, cipher, rsaKey, openRsa } = await setup();
		membersWithoutKey(member('with-both-keys', rsaKey, postQuantumKey), member('with-rsa-key', rsaKey));
		rest.post.mockRejectedValueOnce(keyTypeNotAllowed);

		await expect(room.createGroupKey()).resolves.toBe(true);

		expect(rest.post).toHaveBeenNthCalledWith(2, '/v1/e2e.setRoomKeyID', { rid: 'room-1', keyID: room.keyID });
		expect(cipher.wrappingKeyType).toBe(Rsa.KEY_TYPE);
		expect(suggestedKeys()).toHaveLength(2);
		for (const { key } of [postedBody('/v1/e2e.updateGroupKey'), ...suggestedKeys()]) {
			expect(await openRsa(key)).toBe(cipher.exportedKey);
		}
	});

	it('fails when the server refuses the oldest type too', async () => {
		const { room } = await setup();
		rest.post.mockRejectedValue(keyTypeNotAllowed);

		await expect(room.createGroupKey()).rejects.toBe(keyTypeNotAllowed);

		expect(rest.post).toHaveBeenCalledTimes(2);
	});
});

describe('E2ERoom.encryptGroupKeyForParticipantsWaitingForTheKeys', () => {
	it('gives nothing when no member can open the post-quantum room key', async () => {
		const { room, rsaKey } = await setup();
		await room.createGroupKey();
		jest.spyOn(room, 'isReady').mockReturnValue(true);

		await expect(room.encryptGroupKeyForParticipantsWaitingForTheKeys([member('member', rsaKey)])).resolves.toBeUndefined();
	});
});

describe('E2ERoom.handshake', () => {
	it('waits for the room key when the private key of the user does not open the stored one', async () => {
		const { room, session, store } = await setup();
		const { keyID, E2EKey } = await createKeyFor((await createUserKey()).publicKey);
		store(keyID, { E2EKey });
		session.isReady.mockReturnValue(true);

		await room.handshake();

		expect(room.getState()).toBe('WAITING_KEYS');
	});

	it('uses the key of the member who was first when it arrived before the refusal', async () => {
		const { room, session, store, rsaKey } = await setup();
		const { keyID, E2EKey } = await createKeyFor(rsaKey.public_key);
		session.isReady.mockReturnValue(true);
		rest.post.mockImplementationOnce(async () => {
			store(keyID, { E2EKey });
			throw new FakeResponse(keyAlreadyExists);
		});

		const ready = new Promise((resolve) => room.once('READY', resolve));
		await room.handshake();
		await ready;

		expect(room.keyID).toBe(keyID);
	});

	it.each([
		['the response', new FakeResponse(keyAlreadyExists)],
		['the body of the response', keyAlreadyExists],
	])('waits for the key of the member who was first when the client rejects with %s', async (_, error) => {
		const { room, session } = await setup();
		session.isReady.mockReturnValue(true);
		rest.post.mockRejectedValueOnce(error);

		await room.handshake();

		expect(room.getState()).toBe('WAITING_KEYS');
		expect(room.hasSessionKey()).toBe(false);
	});

	const createKeyOfAnotherMember = async () => {
		const { cipher } = await setup();
		const keyID = await cipher.createKey(POST_QUANTUM_KEY_TYPE);
		return { keyID, exportedKey: cipher.exportedKey, E2EKey: await cipher.wrapKeyFor(mlkem1024.publicKey) };
	};

	it('asks to update the app when the client does not know the type of the room key', async () => {
		const { room, session, store } = await setup();
		store('future1.key-id', { E2EKey: 'future1.key-id.future1.AAAA.BBBB' });
		session.isReady.mockReturnValue(true);

		await room.handshake();

		expect(room.getState()).toBe('UNSUPPORTED_KEY');
	});

	it.each([
		['the member has the room key', { E2EKey: mlkem1024.prefixed }],
		['the member has no room key', {}],
	])('is not supported on a device without native ML-KEM when %s', async (_, subscription) => {
		const { room, session, records } = await setup(subscription);
		records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId: mlkem1024.keyId } as IRoom);
		session.isReady.mockReturnValue(true);
		jest.spyOn(mlkem1024Algorithm, 'isSupported').mockReturnValue(false);

		await room.handshake();

		expect(room.getState()).toBe('UNSUPPORTED_KEY');
	});

	it('opens a room key in the post-quantum format', async () => {
		const { keyID, exportedKey, E2EKey } = await createKeyOfAnotherMember();

		const { room, cipher, session } = await setup({ E2EKey });
		session.isReady.mockReturnValue(true);

		await room.handshake();

		expect(room.getState()).toBe('READY');
		expect(cipher).toMatchObject({ keyID, exportedKey, wrappingKeyType: POST_QUANTUM_KEY_TYPE });
	});
});

describe('E2ERoom.resetRoomKey', () => {
	const openRoomWithoutKey = async () => {
		const context = await setup();
		context.room.setState('ESTABLISHING');
		context.room.setState('WAITING_KEYS');
		return context;
	};

	it('gives a new post-quantum room key to a user without the key of the room', async () => {
		const { room, cipher } = await openRoomWithoutKey();
		room.onRoomKeyReset('lost-key');

		await room.resetRoomKey();

		const { e2eKey, e2eKeyId, currentE2eKeyId } = postedBody('/v1/e2e.resetRoomKey');
		expect(currentE2eKeyId).toBe('lost-key');
		expect(room.keyID).toBe(e2eKeyId);
		expect(await openPostQuantum(e2eKey)).toBe(cipher.exportedKey);
		expect(cipher.oldKeys).toBeUndefined();
	});

	it('gives an RSA room key when the server refuses the post-quantum one', async () => {
		const { room, cipher, openRsa } = await openRoomWithoutKey();
		rest.post.mockRejectedValueOnce(keyTypeNotAllowed);

		await room.resetRoomKey();

		const { e2eKey, e2eKeyId } = rest.post.mock.calls[1][1];
		expect(room.keyID).toBe(e2eKeyId);
		expect(await openRsa(e2eKey)).toBe(cipher.exportedKey);
	});

	it('opens the room when the new key arrives before the answer of the server', async () => {
		const { room, cipher, session, records } = await openRoomWithoutKey();
		session.isReady.mockReturnValue(true);
		rest.post.mockImplementationOnce(async (_path, { e2eKey, e2eKeyId }) => {
			records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId } as IRoom);
			records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', E2EKey: e2eKey } as E2ESubscription);
			room.onRoomKeyReset(e2eKeyId);
			const ready = new Promise((resolve) => room.once('READY', resolve));
			room.keyReceived();
			await ready;
		});

		await room.resetRoomKey();

		expect(room.getState()).toBe('READY');
		expect(cipher.oldKeys).toBeUndefined();
	});

	it('keeps the room without a key when the server refuses the new one', async () => {
		const { room } = await openRoomWithoutKey();
		rest.post.mockRejectedValue({ success: false, error: 'error-e2e-key-reset-failed' });

		await expect(room.resetRoomKey()).rejects.toMatchObject({ error: 'error-e2e-key-reset-failed' });

		expect(room.hasSessionKey()).toBe(false);
		expect(room.getState()).toBe('WAITING_KEYS');
	});

	it('opens a disabled room only after the server accepts the new key', async () => {
		const { room } = await setup();
		room.disable();
		rest.post.mockRejectedValueOnce({ success: false });

		await expect(room.resetRoomKey()).rejects.toMatchObject({ success: false });
		expect(room.getState()).toBe('DISABLED');

		await room.resetRoomKey();
		expect(room.getState()).toBe('READY');
	});

	it('fails when the user has no public key', async () => {
		const { room, session } = await openRoomWithoutKey();
		session.getOwnKeys = () => [{ type: Rsa.KEY_TYPE, publicKey: undefined }];

		await expect(room.resetRoomKey()).rejects.toThrow('No public key found');

		expect(rest.post).not.toHaveBeenCalled();
	});
});

describe('E2ERoom.resetRoomKey of a room with a key', () => {
	const openRoomWithRsaKey = async () => {
		const context = await setup();
		await context.cipher.createKey();
		context.room.setState('ESTABLISHING');
		context.room.setState('READY');
		const rsaRoomKey = { keyID: context.room.keyID, key: context.cipher.key, exportedKey: context.cipher.exportedKey };
		return { ...context, rsaRoomKey };
	};

	it('replaces the RSA room key, and still reads the messages written with it and with an older key', async () => {
		const { room, cipher, rsaRoomKey } = await openRoomWithRsaKey();
		const olderKey = await cipher.generateKey('older-key');
		cipher.oldKeys = [{ e2eKeyId: olderKey.keyID, ts: new Date(), E2EKey: olderKey.key }];
		const content = await room.encryptMessageContent({ msg: 'before' });

		await room.resetRoomKey();

		const { e2eKey, e2eKeyId, currentE2eKeyId } = postedBody('/v1/e2e.resetRoomKey');
		expect(currentE2eKeyId).toBe(rsaRoomKey.keyID);
		expect(room.keyID).toBe(e2eKeyId);
		expect(e2eKeyId).toMatch(/^mlkem1024\./);
		expect(await openPostQuantum(e2eKey)).toBe(cipher.exportedKey);
		expect(cipher.exportedKey).not.toBe(rsaRoomKey.exportedKey);
		await expect(room.decrypt(content)).resolves.toEqual({ msg: 'before' });
		expect(cipher.oldKeys.map(({ e2eKeyId }) => e2eKeyId)).toEqual([rsaRoomKey.keyID, 'older-key']);
	});

	it('replaces a post-quantum room key when the type of the new keys changes', async () => {
		const otherType = 'other1024';
		const other = createKemAlgorithm(otherType, 'ML-KEM-1024');
		keyAlgorithms.set(otherType, other);
		const userKey = { type: otherType, public_key: '', private_key: '', ...(await other.generateUserKey?.()) };
		const { room, cipher, session } = await setup();
		await cipher.createKey(POST_QUANTUM_KEY_TYPE);
		room.setState('ESTABLISHING');
		room.setState('READY');

		session.getOwnKeys = () => [{ type: otherType, publicKey: userKey.public_key }];
		await room.resetRoomKey();

		await expect(unwrapRoomKey(postedBody('/v1/e2e.resetRoomKey').e2eKey, { keys: [userKey] })).resolves.toBe(cipher.exportedKey);
		keyAlgorithms.delete(otherType);
	});

	it('keeps the replaced key when the older keys are still loading', async () => {
		const context = await setup();
		const { room, cipher } = context;
		const olderKey = { e2eKeyId: 'older-key', ts: new Date(), E2EKey: null };
		jest.spyOn(cipher, 'importOldKeys').mockImplementation(async () => {
			await new Promise((resolve) => setTimeout(resolve, 50));
			cipher.oldKeys = [olderKey];
		});
		const replacedKeyId = await cipher.createKey();
		room.setState('ESTABLISHING');
		room.setState('READY');

		await room.resetRoomKey();
		await room.whenOldRoomKeysLoaded();

		expect(cipher.oldKeys?.map(({ e2eKeyId }) => e2eKeyId)).toEqual([replacedKeyId, 'older-key']);
	});

	it('delivers the replaced key and the keys of before it as old keys, each one time', async () => {
		const { room, cipher, records, rsaKey, rsaRoomKey } = await openRoomWithRsaKey();
		const oldKey = async (keyID?: string, exportedKey?: string) => ({
			e2eKeyId: keyID ?? '',
			ts: new Date(),
			E2EKey: await cipher.wrapKeyFor(rsaKey.public_key, { keyID, exportedKey }),
		});
		const oldRoomKeys = [await oldKey(rsaRoomKey.keyID, rsaRoomKey.exportedKey), await oldKey('older-key', 'older')];
		records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', oldRoomKeys } as E2ESubscription);
		membersWithoutKey(member('member', postQuantumKey));

		await room.resetRoomKey();

		const [{ oldKeys }] = suggestedKeys();
		expect(oldKeys.map(({ e2eKeyId }: { e2eKeyId: string }) => e2eKeyId)).toEqual([rsaRoomKey.keyID, 'older-key']);
		expect(await openPostQuantum(oldKeys[0].E2EKey)).toBe(rsaRoomKey.exportedKey);
	});

	it('delivers the replaced key when the subscription does not have it as an old key yet', async () => {
		const { room, rsaRoomKey } = await openRoomWithRsaKey();
		membersWithoutKey(member('member', postQuantumKey));

		await room.resetRoomKey();

		const [{ oldKeys }] = suggestedKeys();
		expect(oldKeys.map(({ e2eKeyId }: { e2eKeyId: string }) => e2eKeyId)).toEqual([rsaRoomKey.keyID]);
	});

	it('keeps the RSA room key when the server refuses the replacement', async () => {
		const { room, cipher, rsaRoomKey } = await openRoomWithRsaKey();
		rest.post.mockRejectedValue({ success: false, error: 'error-e2e-key-reset-failed' });

		await expect(room.resetRoomKey()).rejects.toMatchObject({ error: 'error-e2e-key-reset-failed' });

		expect(cipher).toMatchObject({ ...rsaRoomKey, wrappingKeyType: Rsa.KEY_TYPE });
		expect(cipher.oldKeys).toBeUndefined();
	});

	it('does not take its own replacement for a reset by another member', async () => {
		const { room } = await openRoomWithRsaKey();
		rest.post.mockImplementationOnce(async (_path, { e2eKeyId }) => room.onRoomKeyReset(e2eKeyId));

		await room.resetRoomKey();

		expect(room.hasSessionKey()).toBe(true);
		expect(room.isWaitingKeys()).toBe(false);
	});
});
