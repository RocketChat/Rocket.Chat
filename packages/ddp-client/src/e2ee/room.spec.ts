import type { IRoom } from '@rocket.chat/core-typings';

import * as Rsa from './crypto/rsa';
import type { E2ESubscription } from './dependencies';
import { createSilentLogger } from './logger';
import { E2EMemoryRecords } from './memoryRecords';
import { E2ERoom } from './room';
import { RoomCipher } from './roomCipher';

class FakeResponse {
	constructor(private readonly body: unknown) {}

	clone() {
		return this;
	}

	async json() {
		return this.body;
	}
}
Object.assign(globalThis, { Response: FakeResponse });

const createKeyFor = async (publicKey: string) => {
	const cipher = new RoomCipher({ getPrivateKey: () => undefined });
	const keyID = await cipher.createKey();
	return { keyID, E2EKey: await cipher.wrapKeyFor(publicKey) };
};

const createUserKey = async () => {
	const { publicKey, privateKey } = await Rsa.generate();
	return { privateKey, publicKey: JSON.stringify(await Rsa.exportPublicKey(publicKey)) };
};

const setup = async () => {
	const { privateKey, publicKey } = await createUserKey();
	const rest = { get: jest.fn(async () => ({ users: [] })), post: jest.fn(async (): Promise<unknown> => ({})) };
	const records = new E2EMemoryRecords();
	const store = (e2eKeyId?: string, E2EKey?: string) => {
		records.setRooms({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId } as IRoom);
		records.setSubscriptions({ _id: 'subscription-1', rid: 'room-1', t: 'p', E2EKey } as E2ESubscription);
	};
	const isReady = jest.fn(() => false);
	const room = new E2ERoom('user-1', { _id: 'room-1', t: 'p', encrypted: true } as IRoom, {
		dependencies: { rest: rest as any, records, supportsRoomType: () => true, describeFailure: (failure: string) => failure } as any,
		isReady,
		privateKey,
		publicKey,
		requestSubscriptionKeys: async () => undefined,
		roomLog: createSilentLogger(),
		startDecrypt: () => () => undefined,
	});
	isReady.mockReturnValue(true);
	return { room, rest, store, publicKey };
};

describe('E2ERoom.handshake', () => {
	it('waits for the room key when the private key of the user does not open the stored one', async () => {
		const { room, store } = await setup();
		const { keyID, E2EKey } = await createKeyFor((await createUserKey()).publicKey);
		store(keyID, E2EKey);

		await room.handshake();

		expect(room.getState()).toBe('WAITING_KEYS');
	});

	it('uses the key of the member who was first when it arrived before the refusal', async () => {
		const { room, rest, store, publicKey } = await setup();
		const { keyID, E2EKey } = await createKeyFor(publicKey);
		store();
		rest.post.mockImplementationOnce(async () => {
			store(keyID, E2EKey);
			throw new FakeResponse({ errorType: 'error-room-e2e-key-already-exists' });
		});

		const ready = new Promise((resolve) => room.once('READY', resolve));
		await room.handshake();
		await ready;

		expect(room.keyID).toBe(keyID);
	});

	it('waits for the key of the member who was first when the client rejects with the body of the refusal', async () => {
		const { room, rest, store } = await setup();
		store();
		rest.post.mockRejectedValueOnce({ success: false, errorType: 'error-room-e2e-key-already-exists' });

		await room.handshake();

		expect(room.getState()).toBe('WAITING_KEYS');
	});
});
