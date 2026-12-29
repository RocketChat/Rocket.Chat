import type { IRoom } from '@rocket.chat/core-typings';

import { xwing } from '../../__vectors__/vectors.json';
import { Base64 } from './base64';
import { Binary } from './binary';
import * as Rsa from './crypto/rsa';
import * as Xwing from './crypto/xwing';
import type { E2ESubscription } from './dependencies';
import { createSilentLogger } from './logger';
import { E2EMemoryRecords } from './memoryRecords';
import { PrefixedBase64 } from './prefixed';
import { E2ERoom } from './room';
import type { E2ESession } from './session';

const rest = { get: jest.fn(), post: jest.fn() };

// jsdom has no `Response`.
Object.assign(globalThis, { Response: class {} });

const member = (_id: string, ...keys: { type: string; public_key: string }[]) => ({ _id, keys });
const xwingKey = { type: Xwing.KEY_TYPE, public_key: xwing.publicKey };

const setup = async (subscription: Partial<E2ESubscription> = {}) => {
	const { publicKey, privateKey } = await Rsa.generate();
	const rsaKey = { type: Rsa.KEY_TYPE, public_key: JSON.stringify(await Rsa.exportPublicKey(publicKey)) };

	const records = new E2EMemoryRecords();
	records.setRooms({ _id: 'room-1', t: 'p', encrypted: true } as IRoom);
	records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', ...subscription } as E2ESubscription);

	const session = {
		dependencies: { rest: rest as any, records, supportsRoomType: () => true, describeFailure: (failure: string) => failure } as any,
		isReady: jest.fn(() => false),
		isUserKeyMissing: () => false,
		privateKeys: { rsa: privateKey, xwing: Base64.decode(xwing.secretKey) },
		getOwnKey: (): ReturnType<E2ESession['getOwnKey']> => ({ type: Xwing.KEY_TYPE, publicKey: xwingKey.public_key }),
		requestSubscriptionKeys: jest.fn(async () => undefined),
		roomLog: createSilentLogger(),
		startDecrypt: () => () => undefined,
	};
	const room = new E2ERoom('user-1', { _id: 'room-1', t: 'p', encrypted: true } as IRoom, session);

	const openRsa = async (key: string) => Binary.encode((await Rsa.decrypt(privateKey, PrefixedBase64.decode(key)[1])).buffer);
	return { room, cipher: room['cipher'], session, records, rsaKey, openRsa };
};

const openPostQuantum = async (key: string) =>
	Binary.encode((await Xwing.decrypt(Base64.decode(xwing.secretKey), Xwing.PrefixedKey.decode(key)[1])).buffer);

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
		membersWithoutKey(member('with-key', rsaKey, xwingKey), member('without-key', rsaKey));

		await expect(room.createGroupKey()).resolves.toBe(true);

		expect(await openPostQuantum(postedBody('/v1/e2e.setRoomKeyID').key)).toBe(cipher.exportedKey);
		expect(suggestedKeys()).toEqual([expect.objectContaining({ _id: 'with-key' })]);
		expect(await openPostQuantum(suggestedKeys()[0].key)).toBe(cipher.exportedKey);
	});

	it('gives an RSA room key to everyone when the setting is off, even with a post-quantum key', async () => {
		const { room, cipher, session, rsaKey, openRsa } = await setup();
		session.getOwnKey = () => ({ type: Rsa.KEY_TYPE, publicKey: rsaKey.public_key });
		membersWithoutKey(member('with-both-keys', rsaKey, xwingKey), member('with-rsa-key', rsaKey));

		await room.createGroupKey();

		expect(suggestedKeys()).toHaveLength(2);
		for (const { key } of [postedBody('/v1/e2e.setRoomKeyID'), ...suggestedKeys()]) {
			expect(await openRsa(key)).toBe(cipher.exportedKey);
		}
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
	const createKeyOfAnotherMember = async () => {
		const { cipher } = await setup();
		const keyID = await cipher.createKey(Xwing.KEY_TYPE);
		return { keyID, exportedKey: cipher.exportedKey, E2EKey: await cipher.wrapKeyFor(xwing.publicKey) };
	};

	it('opens a room key in the post-quantum format', async () => {
		const { keyID, exportedKey, E2EKey } = await createKeyOfAnotherMember();

		const { room, cipher, session } = await setup({ E2EKey });
		session.isReady.mockReturnValue(true);

		await room.handshake();

		expect(room.getState()).toBe('READY');
		expect(cipher).toMatchObject({ keyID, exportedKey, wrappingKeyType: Xwing.KEY_TYPE });
	});
});

describe('E2ERoom.resetRoomKey', () => {
	it('gives the user the new room key in the post-quantum format', async () => {
		const { room, cipher } = await setup();

		const { e2eKey = '' } = (await room.resetRoomKey()) ?? {};

		expect(await openPostQuantum(e2eKey)).toBe(cipher.exportedKey);
	});
});

describe('E2ERoom.upgradeGroupKey', () => {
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
		const olderKey = await cipher.generateKey('older-key', Rsa.KEY_TYPE);
		cipher.oldKeys = [{ e2eKeyId: olderKey.keyID, ts: new Date(), E2EKey: olderKey.key }];
		const content = await room.encryptMessageContent({ msg: 'before' });

		await room.upgradeGroupKey();

		const { e2eKey, e2eKeyId, currentE2eKeyId } = postedBody('/v1/e2e.resetRoomKey');
		expect(currentE2eKeyId).toBe(rsaRoomKey.keyID);
		expect(room.keyID).toBe(e2eKeyId);
		expect(await openPostQuantum(e2eKey)).toBe(cipher.exportedKey);
		expect(cipher.exportedKey).not.toBe(rsaRoomKey.exportedKey);
		await expect(room.decrypt(content)).resolves.toEqual({ msg: 'before' });
		expect(cipher.oldKeys.map(({ e2eKeyId }) => e2eKeyId)).toEqual([rsaRoomKey.keyID, 'older-key']);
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

		await room.upgradeGroupKey();
		await room.whenOldRoomKeysLoaded();

		expect(cipher.oldKeys?.map(({ e2eKeyId }) => e2eKeyId)).toEqual([replacedKeyId, 'older-key']);
	});

	it('delivers the replaced key and the keys of before it as old keys, each one time', async () => {
		const { room, cipher, records, rsaKey, rsaRoomKey } = await openRoomWithRsaKey();
		const oldKey = async (keyID?: string, exportedKey?: string) => ({
			e2eKeyId: keyID ?? '',
			ts: new Date(),
			E2EKey: await cipher.wrapKeyFor(rsaKey.public_key, { keyID, exportedKey, wrappingKeyType: Rsa.KEY_TYPE }),
		});
		const oldRoomKeys = [await oldKey(rsaRoomKey.keyID, rsaRoomKey.exportedKey), await oldKey('older-key', 'older')];
		records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', oldRoomKeys } as E2ESubscription);
		membersWithoutKey(member('member', xwingKey));

		await room.upgradeGroupKey();

		const [{ oldKeys }] = suggestedKeys();
		expect(oldKeys.map(({ e2eKeyId }: { e2eKeyId: string }) => e2eKeyId)).toEqual([rsaRoomKey.keyID, 'older-key']);
		expect(await openPostQuantum(oldKeys[0].E2EKey)).toBe(rsaRoomKey.exportedKey);
	});

	it('keeps the RSA room key when the server refuses the replacement', async () => {
		const { room, cipher, rsaRoomKey } = await openRoomWithRsaKey();
		rest.post.mockRejectedValue({ success: false, error: 'error-e2e-key-reset-failed' });

		await room.upgradeGroupKey();

		expect(cipher).toMatchObject({ ...rsaRoomKey, wrappingKeyType: Rsa.KEY_TYPE });
		expect(cipher.oldKeys).toBeUndefined();
	});

	it('does not take its own replacement for a reset by another member', async () => {
		const { room } = await openRoomWithRsaKey();
		rest.post.mockImplementationOnce(async (_path, { e2eKeyId }) => room.onRoomKeyReset(e2eKeyId));

		await room.upgradeGroupKey();

		expect(room.hasSessionKey()).toBe(true);
		expect(room.isWaitingKeys()).toBe(false);
	});

	it('replaces the room key only one time', async () => {
		const { room } = await openRoomWithRsaKey();

		await Promise.all([room.upgradeGroupKey(), room.upgradeGroupKey()]);
		await room.upgradeGroupKey();

		expect(rest.post.mock.calls.filter(([path]) => path === '/v1/e2e.resetRoomKey')).toHaveLength(1);
	});

	it('keeps the RSA room key when the setting is off', async () => {
		const { room, session, rsaKey } = await openRoomWithRsaKey();
		session.getOwnKey = () => ({ type: Rsa.KEY_TYPE, publicKey: rsaKey.public_key });

		await room.upgradeGroupKey();

		expect(rest.post).not.toHaveBeenCalled();
	});
});
