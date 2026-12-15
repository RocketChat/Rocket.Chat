import { createFakeMessage, createFakeRoom, createFakeSubscription } from '../../../tests/mocks/data';
import { Rooms, Subscriptions } from '../../stores';
import { sdk } from '../SDKClient';
import * as Aes from './crypto/aes';
import * as RoomKeyWrap from './crypto/roomKeyWrap';
import { e2e } from './rocketchat.e2e';
import { E2ERoom } from './rocketchat.e2e.room';

jest.mock('./crypto/aes');
jest.mock('../../../client/lib/SDKClient', () => ({
	sdk: { rest: { post: jest.fn() }, publish: jest.fn() },
}));
jest.mock('../../../rocketchat.info', () => ({
	Info: { version: '8.7.0' },
}));

class FakeResponse {
	constructor(
		private readonly body: unknown,
		public readonly status = 400,
	) {}

	clone() {
		return this;
	}

	async json() {
		return this.body;
	}
}
(global as any).Response = FakeResponse;

const makeRoom = () => new E2ERoom('user-1', { _id: 'room-1', t: 'p', encrypted: true } as any);

describe('E2ERoom.createGroupKey', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		(Aes.generate as jest.Mock).mockResolvedValue('group-key');
		(Aes.exportJwk as jest.Mock).mockResolvedValue({ k: 'jwk' });
		jest.replaceProperty(e2e, 'publicKey', '{"kty":"RSA"}');
		jest.spyOn(E2ERoom.prototype, 'encryptGroupKeyForParticipant').mockResolvedValue('mykey');
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('should discard the local key and not distribute it when it loses the race', async () => {
		(sdk.rest.post as jest.Mock).mockRejectedValueOnce(
			new (global as any).Response({ success: false, errorType: 'error-room-e2e-key-already-exists' }),
		);

		const e2eRoom = makeRoom();
		const result = await e2eRoom.createGroupKey();

		expect(result).toBe(false);
		expect(e2eRoom.groupSessionKey).toBeNull();
		expect(e2eRoom.keyID).toBeUndefined();
		expect(sdk.rest.post).toHaveBeenCalledTimes(1); // only setRoomKeyID was called
		expect(sdk.rest.post).toHaveBeenCalledWith('/v1/e2e.setRoomKeyID', { rid: e2eRoom.roomId, keyID: expect.any(String) });
	});

	it('should return true and distribute the key when it wins the race', async () => {
		(sdk.rest.post as jest.Mock).mockResolvedValue({});
		const encryptForOthersSpy = jest.spyOn(E2ERoom.prototype as any, 'encryptKeyForOtherParticipants').mockResolvedValue(undefined);

		const e2eRoom = makeRoom();
		const result = await e2eRoom.createGroupKey();

		expect(result).toBe(true);
		expect(e2eRoom.groupSessionKey).not.toBeNull();

		expect(sdk.rest.post).toHaveBeenCalledWith('/v1/e2e.setRoomKeyID', {
			rid: e2eRoom.roomId,
			keyID: expect.any(String),
		});
		expect(sdk.rest.post).toHaveBeenCalledWith('/v1/e2e.updateGroupKey', {
			rid: e2eRoom.roomId,
			uid: e2eRoom.userId,
			key: 'mykey',
		});

		expect(encryptForOthersSpy).toHaveBeenCalledTimes(1);
		expect(sdk.rest.post).toHaveBeenCalledTimes(2); // both setRoomKeyID and updateGroupKey are called
	});
});

describe('E2ERoom.resetRoomKey', () => {
	let room: E2ERoom;

	beforeEach(async () => {
		jest.clearAllMocks();
		const { publicKey } = await RoomKeyWrap.generate('hpke-p521');
		jest.replaceProperty(e2e, 'publicKey', publicKey);
		jest.mocked(Aes.generate).mockResolvedValue('new-key' as unknown as Awaited<ReturnType<typeof Aes.generate>>);
		jest.mocked(Aes.exportJwk).mockResolvedValue({ k: 'new-key' } as Aes.Jwk);
		room = makeRoom();
		room.keyID = 'previous-key';
		room.groupSessionKey = 'old-key' as unknown as Aes.Key;
		room.sessionKeyExportedString = '{"k":"old-key"}';
		room.setState('READY');
	});

	afterEach(() => jest.restoreAllMocks());

	it('keeps the previous key active when the server rejects the reset', async () => {
		jest.mocked(sdk.rest.post).mockRejectedValueOnce(new Error('offline'));

		await expect(room.resetRoomKey()).rejects.toThrow('offline');

		expect(room.keyID).toBe('previous-key');
		expect(room.groupSessionKey).toBe('old-key');
		expect(room.sessionKeyExportedString).toBe('{"k":"old-key"}');
		expect(room.getState()).toBe('READY');
	});

	it.each([false, true])('installs the replacement after acknowledgement (notification first: %s)', async (notified) => {
		const requestStarted = Promise.withResolvers<string>();
		const response = Promise.withResolvers<{ success: true }>();
		jest.mocked(sdk.rest.post).mockImplementationOnce((_endpoint, params) => {
			requestStarted.resolve((params as unknown as { e2eKeyId: string }).e2eKeyId);
			return response.promise;
		});

		const reset = room.resetRoomKey();
		const newId = await requestStarted.promise;

		expect(room.keyID).toBe('previous-key');
		expect(room.groupSessionKey).toBe('old-key');
		if (notified) {
			room.onRoomKeyReset(newId);
		}
		response.resolve({ success: true });
		await reset;

		expect(room.keyID).toBe(newId);
		expect(room.groupSessionKey).toBe('new-key');
		expect(room.getState()).toBe('READY');
	});
});

describe('E2ERoom room key wrapping', () => {
	afterEach(() => {
		Rooms.state.remove((room) => room._id === 'room-1');
		Subscriptions.state.remove((sub) => sub._id === 'stale-key-subscription');
		jest.restoreAllMocks();
	});

	it('distributes a room key to legacy and hybrid recipients when another recipient has an invalid public key', async () => {
		const [legacy, hybrid] = await Promise.all([RoomKeyWrap.generate('rsa-2048'), RoomKeyWrap.generate('hpke-xwing')]);
		const e2eRoom = makeRoom();
		(Aes.generate as jest.Mock).mockResolvedValue('group-key');
		(Aes.exportJwk as jest.Mock).mockResolvedValue({ k: 'room-key' });
		await e2eRoom.createNewGroupKey();
		jest.spyOn(e2eRoom, 'isReady').mockReturnValue(true);

		const wrappedKeys = await e2eRoom.encryptGroupKeyForParticipantsWaitingForTheKeys([
			{ _id: 'legacy', public_key: legacy.publicKey },
			{ _id: 'invalid', public_key: '{}' },
			{ _id: 'hybrid', public_key: hybrid.publicKey },
		]);

		expect(wrappedKeys?.map(({ _id }) => _id)).toEqual(['legacy', 'hybrid']);
		for (const { _id, key } of wrappedKeys ?? []) {
			const { privateKey } = _id === 'legacy' ? legacy : hybrid;
			const recipient = await RoomKeyWrap.importPrivateKey(privateKey);
			const [kid, plaintext] = await RoomKeyWrap.unwrap(recipient, e2eRoom.roomId, key);
			expect(kid).toBe(e2eRoom.keyID);
			expect(new TextDecoder().decode(plaintext)).toBe('{"k":"room-key"}');
		}
	});
	it('rejects a valid wrap for an earlier room key without changing the current room state', async () => {
		const { publicKey, privateKey } = await RoomKeyWrap.generate('hpke-xwing');
		jest.replaceProperty(e2e, 'privateKey', await RoomKeyWrap.importPrivateKey(privateKey));
		const e2eRoom = makeRoom();
		e2eRoom.keyID = 'current-key';
		const recipient = await RoomKeyWrap.importPublicKey(publicKey);
		const olderKey = await RoomKeyWrap.wrap(
			recipient,
			e2eRoom.roomId,
			'older-key',
			new TextEncoder().encode('{"k":"old-room-key"}').buffer,
		);

		await expect(e2eRoom.importGroupKey(olderKey)).resolves.toBe(false);
		expect(e2eRoom.keyID).toBe('current-key');
		expect(e2eRoom.groupSessionKey).toBeNull();
		expect(e2eRoom.sessionKeyExportedString).toBeUndefined();
	});

	it('imports the current key after a reset while the room store still has the previous key ID', async () => {
		const { publicKey, privateKey } = await RoomKeyWrap.generate('hpke-xwing');
		jest.replaceProperty(e2e, 'privateKey', await RoomKeyWrap.importPrivateKey(privateKey));
		const e2eRoom = makeRoom();
		Rooms.state.store(createFakeRoom({ _id: e2eRoom.roomId, e2eKeyId: 'previous-key' }));
		e2eRoom.keyID = 'reset-key';
		const recipient = await RoomKeyWrap.importPublicKey(publicKey);
		const wrapped = await RoomKeyWrap.wrap(recipient, e2eRoom.roomId, 'reset-key', new TextEncoder().encode('{"k":"new-key"}').buffer);
		jest.mocked(Aes.importKey).mockResolvedValueOnce('new-key' as unknown as Aes.Key);

		await expect(e2eRoom.importGroupKey(wrapped)).resolves.toBe(true);
		expect(e2eRoom.groupSessionKey).toBe('new-key');
	});

	it('requests the current room key when the subscription still has a previous key', async () => {
		const { publicKey, privateKey } = await RoomKeyWrap.generate('rsa-2048');
		jest.replaceProperty(e2e, 'privateKey', await RoomKeyWrap.importPrivateKey(privateKey));
		const e2eRoom = makeRoom();
		e2eRoom.keyID = 'reset-key';
		const recipient = await RoomKeyWrap.importPublicKey(publicKey);
		const E2EKey = await RoomKeyWrap.wrap(recipient, e2eRoom.roomId, 'previous-key', new TextEncoder().encode('{"k":"old-key"}').buffer);
		Subscriptions.state.store(createFakeSubscription({ _id: 'stale-key-subscription', rid: e2eRoom.roomId, E2EKey }));
		jest.spyOn(e2e, 'isReady').mockReturnValue(true);

		await e2eRoom.handshake();

		expect(e2eRoom.getState()).toBe('WAITING_KEYS');
		expect(e2eRoom.groupSessionKey).toBeNull();
		expect(sdk.publish).toHaveBeenCalledWith('notify-room-users', ['room-1/e2ekeyRequest', 'room-1', 'reset-key']);
	});
});

describe('E2ERoom.decryptSubscription', () => {
	it('should store the decrypted last message so the room list shows it', async () => {
		const e2eRoom = makeRoom();
		jest.spyOn(e2eRoom, 'decrypt').mockResolvedValue({ msg: 'hello' });
		const lastMessage = createFakeMessage({
			rid: 'room-1',
			t: 'e2e',
			msg: '',
			content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'encrypted' },
		});
		Subscriptions.state.store(createFakeSubscription({ _id: 'subscription-1', rid: 'room-1', lastMessage }));
		const stored = Subscriptions.state.get('subscription-1');

		await e2eRoom.decryptSubscription();

		expect(Subscriptions.state.get('subscription-1')).not.toBe(stored);
		expect(Subscriptions.state.get('subscription-1')?.lastMessage).toMatchObject({ msg: 'hello', e2e: 'done' });
	});
});
