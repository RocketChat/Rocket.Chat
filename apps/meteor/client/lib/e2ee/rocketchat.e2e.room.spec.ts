import type { IMessage } from '@rocket.chat/core-typings';

import { createFakeMessage, createFakeSubscription } from '../../../tests/mocks/data';
import { Subscriptions } from '../../stores';
import { sdk } from '../SDKClient';
import * as Aes from './crypto/aes';
import { e2e } from './rocketchat.e2e';
import { E2ERoom } from './rocketchat.e2e.room';

jest.mock('./crypto/aes');
jest.mock('../../../client/lib/SDKClient', () => ({
	sdk: { rest: { post: jest.fn() } },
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
		jest.replaceProperty(e2e, 'publicKey', '{"kty":"RSA"}');
		jest.spyOn(E2ERoom.prototype as any, 'encryptGroupKeyForParticipant').mockResolvedValue('mykey');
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

	it('keeps what a store update changed in the subscription while the last message was being decrypted', async () => {
		const e2eRoom = makeRoom();
		let finishDecrypt: (content: { msg: string }) => void = () => undefined;
		jest.spyOn(e2eRoom, 'decrypt').mockReturnValue(
			new Promise((resolve) => {
				finishDecrypt = resolve;
			}),
		);
		const lastMessage = createFakeMessage({
			rid: 'room-1',
			t: 'e2e',
			msg: '',
			content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'encrypted' },
		});
		Subscriptions.state.store(createFakeSubscription({ _id: 'subscription-1', rid: 'room-1', lastMessage }));

		const decrypting = e2eRoom.decryptSubscription();
		Subscriptions.state.update(
			(record) => record.rid === 'room-1',
			(record) => ({ ...record, draft: 'restored draft' }),
		);
		finishDecrypt({ msg: 'hello' });
		await decrypting;

		expect(Subscriptions.state.get('subscription-1')).toMatchObject({ draft: 'restored draft', lastMessage: { msg: 'hello' } });
	});

	const decryptWhile = async (
		change: () => void,
		original: Partial<IMessage> = { content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'encrypted' } },
	) => {
		const e2eRoom = makeRoom();
		let finishDecrypt: (content: { msg: string }) => void = () => undefined;
		jest.spyOn(e2eRoom, 'decrypt').mockImplementation(
			() =>
				new Promise((resolve) => {
					finishDecrypt = resolve;
				}),
		);
		const lastMessage = createFakeMessage({
			_id: 'old-message',
			rid: 'room-1',
			t: 'e2e',
			msg: '',
			...original,
		});
		Subscriptions.state.store(createFakeSubscription({ _id: 'subscription-1', rid: 'room-1', lastMessage }));

		const decrypting = e2eRoom.decryptSubscription();
		change();
		finishDecrypt({ msg: 'hello' });
		await decrypting;
	};

	it('does not replace a newer last message with the one that finished decrypting', async () => {
		const newer = createFakeMessage({ _id: 'new-message', rid: 'room-1', msg: 'newer' });

		await decryptWhile(() =>
			Subscriptions.state.update(
				(record) => record.rid === 'room-1',
				(record) => ({ ...record, lastMessage: newer }),
			),
		);

		expect(Subscriptions.state.get('subscription-1')?.lastMessage).toEqual(newer);
	});

	it('does not replace an edit of the same last message that arrived while the old text was decrypted', async () => {
		const edited = createFakeMessage({
			_id: 'old-message',
			rid: 'room-1',
			t: 'e2e',
			msg: '',
			content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'encrypted-after-edit' },
		});

		await decryptWhile(() =>
			Subscriptions.state.update(
				(record) => record.rid === 'room-1',
				(record) => ({ ...record, lastMessage: edited }),
			),
		);

		expect(Subscriptions.state.get('subscription-1')?.lastMessage).toEqual(edited);
	});

	it('does not replace an edit of an old-format last message, whose ciphertext is in msg', async () => {
		const edited = createFakeMessage({ _id: 'old-message', rid: 'room-1', t: 'e2e', msg: 'ciphertext-after-edit' });

		await decryptWhile(
			() =>
				Subscriptions.state.update(
					(record) => record.rid === 'room-1',
					(record) => ({ ...record, lastMessage: edited }),
				),
			{ msg: 'ciphertext-before-edit' },
		);

		expect(Subscriptions.state.get('subscription-1')?.lastMessage).toEqual(edited);
	});

	it('does not bring back a subscription that was removed while its last message was decrypted', async () => {
		await decryptWhile(() => Subscriptions.state.delete('subscription-1'));

		expect(Subscriptions.state.get('subscription-1')).toBeUndefined();
	});
});
