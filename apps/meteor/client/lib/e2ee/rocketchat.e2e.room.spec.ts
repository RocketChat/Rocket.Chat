import type { IMessage } from '@rocket.chat/core-typings';
import { E2ERoom } from '@rocket.chat/ddp-client/e2ee';
import { waitFor } from '@testing-library/react';

import { createFakeMessage, createFakeSubscription } from '../../../tests/mocks/data';
import { Messages, Rooms, Subscriptions } from '../../stores';
import { toSearchDoc } from '../e2eeSearch/toSearchDoc';
import { sdk } from '../SDKClient';
import { e2e } from './rocketchat.e2e';

jest.mock('../../../client/lib/SDKClient', () => ({
	sdk: { rest: { post: jest.fn(), get: jest.fn() } },
}));
jest.mock('../../../rocketchat.info', () => ({
	Info: { version: '8.7.0' },
}));
// The placeholder of an undecryptable message is a translated string. Without translations, `t` returns ''.
jest.mock('../../../lib/i18n', () => ({
	...jest.requireActual('../../../lib/i18n'),
	t: (key: string) => key,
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

const shareKey = (from: E2ERoom, to: E2ERoom) => {
	to['cipher'].key = from['cipher'].key;
	to['cipher'].keyID = from.keyID;
};

const makeRoom = () => new E2ERoom('user-1', { _id: 'room-1', t: 'p', encrypted: true } as any, e2e);

describe('E2ERoom.createGroupKey', () => {
	beforeEach(() => {
		jest.clearAllMocks();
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
		expect(e2eRoom.hasSessionKey()).toBe(false);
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
		expect(e2eRoom.hasSessionKey()).toBe(true);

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
	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('should send the new key to the server, and fail when the server refuses it', async () => {
		jest.replaceProperty(e2e, 'publicKey', '{"kty":"RSA"}');
		const e2eRoom = makeRoom();
		jest.spyOn(e2eRoom['cipher'], 'wrapKeyFor').mockResolvedValue('mykey');

		await e2eRoom.resetRoomKey();
		expect(sdk.rest.post).toHaveBeenLastCalledWith('/v1/e2e.resetRoomKey', { rid: 'room-1', e2eKeyId: e2eRoom.keyID, e2eKey: 'mykey' });

		(sdk.rest.post as jest.Mock).mockRejectedValueOnce(new Error('error-e2e-key-reset-failed'));
		await expect(e2eRoom.resetRoomKey()).rejects.toThrow('error-e2e-key-reset-failed');
	});
});

describe('E2ERoom.decryptMessage and the search index', () => {
	// The server stores a file under the SHA-256 hash of its real name.
	const storedFileName = 'a'.repeat(64);

	const encryptedMessage = (overrides: Record<string, unknown> = {}) =>
		({
			_id: 'm1',
			rid: 'room-1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			u: { _id: 'user-2', username: 'bob' },
			ts: new Date('2026-10-01T10:00:00.000Z'),
			_updatedAt: new Date('2026-10-01T10:00:00.000Z'),
			content: { algorithm: 'rc.v2.aes-sha2', kid: 'key-1', iv: 'aXY=', ciphertext: 'Y2lwaGVy' },
			...overrides,
		}) as any;

	afterEach(() => {
		jest.clearAllMocks();
	});

	it('gives no search document for a message whose room key is missing', async () => {
		const e2eRoom = makeRoom();

		const decrypted = await e2eRoom.decryptMessage(encryptedMessage());

		expect(toSearchDoc(decrypted as any)).toBeUndefined();
	});

	it('gives no search document for a file message whose room key is missing, and does not index the stored file name', async () => {
		const e2eRoom = makeRoom();

		const decrypted = await e2eRoom.decryptMessage(
			encryptedMessage({
				file: { _id: 'f1', name: storedFileName, type: 'image/png' },
				files: [{ _id: 'f1', name: storedFileName, type: 'image/png' }],
			}),
		);

		expect(toSearchDoc(decrypted as any)).toBeUndefined();
	});

	it('indexes the same message once its room key arrives', async () => {
		const e2eRoom = makeRoom();
		const sender = makeRoom();
		await sender['cipher'].createKey();
		const message = encryptedMessage({ content: await sender.encryptMessageContent({ msg: 'hello after the key' }) });
		expect(toSearchDoc((await e2eRoom.decryptMessage(message)) as any)).toBeUndefined();

		shareKey(sender, e2eRoom);

		const decrypted = await e2eRoom.decryptMessage(message);

		expect(toSearchDoc(decrypted as any)).toMatchObject({ id: 'm1', body: 'hello after the key', kind: 'text' });
	});

	it('indexes a message whose decrypted payload has a field named like the marker of a failed decrypt', async () => {
		const e2eRoom = makeRoom();
		await e2eRoom['cipher'].createKey();
		const content = await e2eRoom.encryptMessageContent({ msg: 'hello with a field', decryptFailure: 'wrong-key' } as any);

		const decrypted = await e2eRoom.decryptMessage(encryptedMessage({ content }));

		expect(decrypted).not.toHaveProperty('decryptFailure');
		expect(toSearchDoc(decrypted as any)).toMatchObject({ id: 'm1', body: 'hello with a field', kind: 'text' });
	});
});

describe('E2ERoom.decryptSubscription', () => {
	it('should store the decrypted last message so the room list shows it', async () => {
		const e2eRoom = makeRoom();
		jest.spyOn(e2eRoom['cipher'], 'decrypt').mockResolvedValue({ content: { msg: 'hello' } });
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
		let finishDecrypt: (result: { content: { msg: string } }) => void = () => undefined;
		jest.spyOn(e2eRoom['cipher'], 'decrypt').mockReturnValue(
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
		finishDecrypt({ content: { msg: 'hello' } });
		await decrypting;

		expect(Subscriptions.state.get('subscription-1')).toMatchObject({ draft: 'restored draft', lastMessage: { msg: 'hello' } });
	});

	const decryptWhile = async (
		change: () => void,
		original: Partial<IMessage> = { content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'encrypted' } },
	) => {
		const e2eRoom = makeRoom();
		let finishDecrypt: (result: { content: { msg: string } }) => void = () => undefined;
		jest.spyOn(e2eRoom['cipher'], 'decrypt').mockImplementation(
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
		finishDecrypt({ content: { msg: 'hello' } });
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

describe('E2ERoom room key reset by another member', () => {
	const receiveNewKeyAfterReset = async () => {
		const room = makeRoom();
		const roomCipher = room['cipher'];
		const previousKeyId = await roomCipher.createKey();
		const previousKey = roomCipher.exportedKey as string;
		const content = await room.encryptMessageContent({ msg: 'old message' });
		const message = { ...createFakeMessage({ _id: 'm1', rid: 'room-1', msg: '' }), t: 'e2e', e2e: 'pending', content } as IMessage;
		room.keyReceived();
		room.setState('READY');
		expect(room.isReady()).toBe(true);
		// Lets everything the first READY starts finish before the reset.
		await new Promise((resolve) => setTimeout(resolve, 0));

		room.onRoomKeyReset('next-key');
		Subscriptions.state.store({
			...createFakeSubscription({ rid: 'room-1' }),
			oldRoomKeys: [{ e2eKeyId: previousKeyId, ts: new Date(), E2EKey: 'wrapped-previous-key' }],
		});
		jest.spyOn(roomCipher, 'unwrapKey').mockResolvedValue(previousKey);

		room.keyReceived();
		await roomCipher.createKey();
		return { room, message };
	};

	afterEach(() => {
		Subscriptions.state.replaceAll([]);
		Messages.state.replaceAll([]);
		jest.restoreAllMocks();
	});

	it('still decrypts messages sent with the previous key', async () => {
		const { room, message } = await receiveNewKeyAfterReset();

		room.setState('READY');
		await room.whenOldRoomKeysLoaded();

		await expect(room.decryptMessage(message)).resolves.toMatchObject({ msg: 'old message', e2e: 'done' });
	});

	it('decrypts the messages that arrived while it waited for the new key', async () => {
		const { room, message } = await receiveNewKeyAfterReset();
		Messages.state.store(message);

		room.setState('READY');

		await waitFor(() => expect(Messages.state.get('m1')).toMatchObject({ msg: 'old message', e2e: 'done' }));
	});
});

describe('E2ERoom.decrypt', () => {
	it.each([
		['too short to hold a key id', 'short'],
		['missing its fields', { algorithm: 'rc.v2.aes-sha2', kid: '', iv: '', ciphertext: '' } as const],
		['misplacing the base64 padding', `${'k'.repeat(12)}====`],
	])('reports content %s as undecryptable instead of throwing', async (_, content) => {
		await expect(makeRoom().decrypt(content)).resolves.toEqual({ msg: 'E2E_indecipherable', decryptFailure: 'malformed' });
	});

	it('reports content of another key as a key error', async () => {
		const [sender, receiver] = [makeRoom(), makeRoom()];
		await sender['cipher'].createKey();
		await receiver['cipher'].createKey();

		const content = await sender.encryptMessageContent({ msg: 'hi' });

		await expect(receiver.decrypt(content)).resolves.toEqual({ msg: 'E2E_Key_Error', decryptFailure: 'wrong-key' });
	});

	it('adds the upload content to an upload record and keeps the identity the server gave it', async () => {
		const room = makeRoom();
		await room['cipher'].createKey();
		const content = await room.encryptMessageContent({ type: 'image/png', name: 'cat.png', _id: 'forged', path: '/evil' } as any);
		const record = { _id: 'f1', rid: 'room-1', path: '/real', content };

		expect(await room.decryptContent(record as any)).toEqual({ ...record, type: 'image/png', name: 'cat.png' });
	});
});

describe('E2ERoom.importSuggestedKey', () => {
	it('refuses a malformed key instead of throwing', async () => {
		await expect(makeRoom().importSuggestedKey('malformed')).resolves.toBe(false);
	});
});

describe('E2ERoom key distribution', () => {
	const makeRoomSharingWithAllBut = (invalidKey: string) => {
		const room = makeRoom();
		jest.spyOn(room, 'isReady').mockReturnValue(true);
		jest.spyOn(room, 'encryptGroupKeyForParticipant').mockImplementation(async (key) => (key === invalidKey ? undefined : `for-${key}`));
		return room;
	};

	beforeEach(() => jest.clearAllMocks());

	it('leaves out only the waiting users whose public key is invalid', async () => {
		const room = makeRoomSharingWithAllBut('invalid');

		const keys = await room.encryptGroupKeyForParticipantsWaitingForTheKeys([
			{ _id: 'u1', public_key: 'invalid' },
			{ _id: 'u2', public_key: 'valid' },
		]);

		expect(keys).toEqual([{ _id: 'u2', key: 'for-valid' }]);
	});

	it('uses only the public key of the type of the room key from the key list of a waiting user', async () => {
		const room = makeRoomSharingWithAllBut('invalid');
		const otherKey = { type: 'other', public_key: 'other' };

		const keys = await room.encryptGroupKeyForParticipantsWaitingForTheKeys([
			{ _id: 'u1', keys: [otherKey] },
			{ _id: 'u2', keys: [otherKey, { type: 'rsa', public_key: 'valid' }] },
		]);

		expect(keys).toEqual([{ _id: 'u2', key: 'for-valid' }]);
	});

	it('shares a new room key with the other members when one has an invalid public key', async () => {
		const room = makeRoomSharingWithAllBut('invalid');
		(sdk.rest.get as jest.Mock).mockResolvedValue({
			users: [
				{ _id: 'u1', e2e: { public_key: 'invalid' } },
				{ _id: 'u2', e2e: { public_key: 'valid' } },
			],
		});

		await room.encryptKeyForOtherParticipants();

		expect(sdk.rest.post).toHaveBeenCalledWith('/v1/e2e.provideUsersSuggestedGroupKeys', {
			usersSuggestedGroupKeys: { 'room-1': [{ _id: 'u2', key: 'for-valid', oldKeys: undefined }] },
		});
	});
});

describe('E2ERoom.handshake', () => {
	beforeEach(() => {
		jest.spyOn(e2e, 'isReady').mockReturnValue(true);
		jest.spyOn(Subscriptions.state, 'find').mockReturnValue(undefined);
		jest.spyOn(Rooms.state, 'get').mockReturnValue({ _id: 'room-1', t: 'p', e2eKeyId: 'kid' } as any);
	});

	afterEach(() => jest.restoreAllMocks());

	it('does not become ready with a malformed room key', async () => {
		jest.spyOn(Subscriptions.state, 'find').mockReturnValue(createFakeSubscription({ rid: 'room-1', E2EKey: 'malformed' }));
		const room = makeRoom();

		await room.handshake();

		expect(room.getState()).toBe('ERROR');
	});

	it('asks the server for the key of a room whose key the user does not have', async () => {
		const request = jest.spyOn(e2e, 'requestSubscriptionKeys').mockResolvedValue(undefined);
		const room = makeRoom();

		await room.handshake();

		expect(request).toHaveBeenCalled();
		expect(room.getState()).toBe('WAITING_KEYS');
	});

	it('keeps waiting for the key when the request fails', async () => {
		jest.spyOn(e2e, 'requestSubscriptionKeys').mockRejectedValue(new Error('network'));
		const room = makeRoom();

		await room.handshake();

		expect(room.getState()).toBe('WAITING_KEYS');
	});
});

describe('E2ERoom after a room key reset', () => {
	const wrappedKey = (kid: string) => `${kid}${'A'.repeat(342)}==`;
	const previousKey = wrappedKey('00000000-0000-0000-0000-0000000000aa');
	const currentKeyId = '00000000-0000-0000-0000-0000000000bb';

	const setRoomKeyId = (e2eKeyId: string) => Rooms.state.store({ _id: 'room-1', t: 'p', encrypted: true, e2eKeyId } as any);

	beforeEach(() => setRoomKeyId(currentKeyId));

	afterEach(() => {
		Rooms.state.delete('room-1');
		Subscriptions.state.delete('subscription-1');
		jest.restoreAllMocks();
	});

	it('refuses a suggestion of the previous key and takes one of the current key', async () => {
		const room = makeRoom();
		const importGroupKey = jest.spyOn(room, 'importGroupKey').mockResolvedValue(true);

		await expect(room.importSuggestedKey(previousKey)).resolves.toBe(false);
		expect(importGroupKey).not.toHaveBeenCalled();

		await expect(room.importSuggestedKey(wrappedKey(currentKeyId))).resolves.toBe(true);
	});

	it('takes a key whose old-format ID was written by another client', async () => {
		setRoomKeyId('eyJhbGciOiJB');
		const room = makeRoom();
		jest.spyOn(room, 'importGroupKey').mockResolvedValue(true);

		await expect(room.importSuggestedKey(wrappedKey('eyJrdHkiOiJv'))).resolves.toBe(true);
	});

	it('takes a key with an old-format ID in a room with a newer ID, until the room key is reset', async () => {
		const room = Object.assign(makeRoom(), { roomKeyId: currentKeyId });
		expect(room.isCurrentRoomKey(wrappedKey('eyJrdHkiOiJv'))).toBe(true);

		setRoomKeyId('00000000-0000-0000-0000-0000000000cc');

		expect(room.isCurrentRoomKey(wrappedKey('eyJrdHkiOiJv'))).toBe(false);
	});

	it('asks for the current key while the subscription still has the previous one', async () => {
		jest.spyOn(e2e, 'isReady').mockReturnValue(true);
		const request = jest.spyOn(e2e, 'requestSubscriptionKeys').mockResolvedValue(undefined);
		Subscriptions.state.store({ ...createFakeSubscription({ _id: 'subscription-1', rid: 'room-1' }), E2EKey: previousKey } as any);
		const room = makeRoom();
		const importGroupKey = jest.spyOn(room, 'importGroupKey');

		await room.handshake();

		expect(importGroupKey).not.toHaveBeenCalled();
		expect(room.isWaitingKeys()).toBe(true);
		expect(request).toHaveBeenCalledTimes(1);
	});
});

describe('E2ERoom.shouldConvertSentMessages', () => {
	const makeReadyRoom = () => {
		const room = makeRoom();
		room.state = 'READY';
		return room;
	};

	it('should convert a message sent before the room was resumed', async () => {
		const room = makeReadyRoom();
		const pending = room.shouldConvertSentMessages({ msg: 'hello' });

		room.resume();

		await expect(pending).resolves.toBe(true);
	});

	it('should not convert a message sent before the room was paused', async () => {
		const room = makeReadyRoom();
		const pending = room.shouldConvertSentMessages({ msg: 'hello' });

		room.pause();

		await expect(pending).resolves.toBe(false);
	});

	it('should not convert a slash command sent before the room was resumed', async () => {
		const room = makeReadyRoom();
		const pending = room.shouldConvertSentMessages({ msg: '/help' });

		room.resume();

		await expect(pending).resolves.toBe(false);
	});

	it('should not convert a message when the room stops being ready before it is resumed', async () => {
		const room = makeReadyRoom();
		const pending = room.shouldConvertSentMessages({ msg: 'hello' });

		room.state = 'WAITING_KEYS';
		room.resume();

		await expect(pending).resolves.toBe(false);
	});
});
