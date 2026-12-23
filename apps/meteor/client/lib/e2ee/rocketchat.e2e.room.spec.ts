import type { IMessage } from '@rocket.chat/core-typings';
import { Aes, PrefixedBase64, Rsa } from '@rocket.chat/ddp-client/e2ee';
import { waitFor } from '@testing-library/react';

import { createFakeMessage, createFakeSubscription } from '../../../tests/mocks/data';
import { Messages, Rooms, Subscriptions } from '../../stores';
import { toSearchDoc } from '../e2eeSearch/toSearchDoc';
import { sdk } from '../SDKClient';
import { e2e } from './rocketchat.e2e';
import { E2ERoom } from './rocketchat.e2e.room';

jest.mock('@rocket.chat/ddp-client/e2ee', () => ({
	...jest.requireActual('@rocket.chat/ddp-client/e2ee'),
	Aes: jest.createMockFromModule<typeof import('@rocket.chat/ddp-client/e2ee')>('@rocket.chat/ddp-client/e2ee').Aes,
	Rsa: { ...jest.requireActual('@rocket.chat/ddp-client/e2ee').Rsa, decrypt: jest.fn() },
}));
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

describe('E2ERoom when the room key changes', () => {
	const wrappedKey = (kid: string) => PrefixedBase64.encode([kid, new Uint8Array(256)]);

	beforeEach(() => {
		jest.replaceProperty(e2e, 'privateKey', {} as Rsa.PrivateKey);
		(Rsa.decrypt as jest.Mock).mockResolvedValue(new TextEncoder().encode('{}'));
	});

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('labels a message with the key that encrypted it', async () => {
		const room = makeRoom();
		room.keyID = 'old-key';
		room.groupSessionKey = 'old' as unknown as Aes.Key;
		(Aes.encrypt as jest.Mock).mockResolvedValueOnce({ iv: new Uint8Array(12), ciphertext: new Uint8Array(1) });

		const encrypting = room.encryptMessageContent({ msg: 'hi' });
		room.onRoomKeyReset('new-key');

		await expect(encrypting).resolves.toMatchObject({ kid: 'old-key' });
	});

	it('does not use a key that the room replaced while it was being opened', async () => {
		const room = makeRoom();
		room.keyID = 'old-key';
		(Aes.importKey as jest.Mock).mockResolvedValueOnce('old');

		const importing = room.importGroupKey(wrappedKey('00000000-0000-0000-0000-0000000000aa'));
		room.onRoomKeyReset('new-key');

		await expect(importing).resolves.toBe(false);
		expect(room.groupSessionKey).toBeNull();
		expect(room.keyID).toBe('new-key');
	});

	it('accepts the same key twice at a time when its old-format ID is not the one of the room', async () => {
		const room = new E2ERoom('user-1', { _id: 'room-1', t: 'p', encrypted: true, e2eKeyId: 'room-key-id' } as any);
		(Aes.importKey as jest.Mock).mockResolvedValueOnce('same').mockResolvedValueOnce('same again');
		const key = wrappedKey('eyJhbGciOiJB');

		await expect(Promise.all([room.importGroupKey(key), room.importGroupKey(key)])).resolves.toEqual([true, true]);
		expect(room.keyID).toBe('room-key-id');
	});

	it('keeps the ID of the room key when a key with another ID replaces it', async () => {
		const kid = '00000000-0000-0000-0000-0000000000bb';
		const room = makeRoom();
		room.keyID = 'old-key';
		room.groupSessionKey = 'old' as unknown as Aes.Key;
		(Aes.importKey as jest.Mock).mockResolvedValueOnce('new');

		await expect(room.importGroupKey(wrappedKey(kid))).resolves.toBe(true);

		expect(room.keyID).toBe('old-key');
		expect(room.groupSessionKey).toBe('new');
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
		const message = encryptedMessage();
		expect(toSearchDoc((await e2eRoom.decryptMessage(message)) as any)).toBeUndefined();

		e2eRoom.groupSessionKey = { algorithm: { name: 'AES-CTR' }, extractable: false, type: 'secret', usages: ['decrypt'] } as any;
		(Aes.decrypt as jest.Mock).mockResolvedValueOnce(JSON.stringify({ msg: 'hello after the key' }));

		const decrypted = await e2eRoom.decryptMessage(message);

		expect(toSearchDoc(decrypted as any)).toMatchObject({ id: 'm1', body: 'hello after the key', kind: 'text' });
	});

	it('indexes a message whose decrypted payload has a field named like the marker of a failed decrypt', async () => {
		const e2eRoom = makeRoom();
		e2eRoom.groupSessionKey = { algorithm: { name: 'AES-CTR' }, extractable: false, type: 'secret', usages: ['decrypt'] } as any;
		(Aes.decrypt as jest.Mock).mockResolvedValueOnce(JSON.stringify({ msg: 'hello with a field', decryptFailed: true }));

		const decrypted = await e2eRoom.decryptMessage(encryptedMessage());

		expect(decrypted).not.toHaveProperty('decryptFailed');
		expect(toSearchDoc(decrypted as any)).toMatchObject({ id: 'm1', body: 'hello with a field', kind: 'text' });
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

describe('E2ERoom room key reset by another member', () => {
	const encryptedMessage = (_id: string) =>
		({
			_id,
			rid: 'room-1',
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			content: { algorithm: 'rc.v2.aes-sha2', kid: 'key-1', iv: 'aXY=', ciphertext: 'Y2lwaGVy' },
		}) as any;

	const aesKey = () => ({ algorithm: { name: 'AES-GCM' }, extractable: false, type: 'secret', usages: ['decrypt'] }) as unknown as Aes.Key;
	const previousKey = aesKey();

	const resetRoomKeyAndReceiveNewOne = async (e2eRoom: E2ERoom) => {
		e2eRoom.keyID = 'key-1';
		e2eRoom.groupSessionKey = previousKey;
		e2eRoom.keyReceived();
		e2eRoom.setState('READY');
		expect(e2eRoom.isReady()).toBe(true);
		// Lets everything the first READY starts finish before the reset.
		await new Promise((resolve) => setTimeout(resolve, 0));

		e2eRoom.onRoomKeyReset('key-2');
		Subscriptions.state.store({
			...createFakeSubscription({ rid: 'room-1' }),
			oldRoomKeys: [{ e2eKeyId: 'key-1', ts: new Date(), E2EKey: 'encrypted-previous-key' }],
		});

		e2eRoom.keyReceived();
		e2eRoom.groupSessionKey = aesKey();
	};

	beforeEach(() => {
		jest.spyOn(E2ERoom.prototype, 'decryptSessionKey').mockResolvedValue(previousKey);
		(Aes.decrypt as jest.Mock).mockImplementation(async (key) => {
			if (key !== previousKey) {
				throw new Error('wrong key');
			}
			return JSON.stringify({ msg: 'old message' });
		});
	});

	afterEach(() => {
		Subscriptions.state.replaceAll([]);
		Messages.state.replaceAll([]);
		(Aes.decrypt as jest.Mock).mockReset();
		jest.restoreAllMocks();
	});

	it('still decrypts messages sent with the previous key', async () => {
		const e2eRoom = makeRoom();
		await resetRoomKeyAndReceiveNewOne(e2eRoom);

		e2eRoom.setState('READY');
		await e2eRoom.whenOldRoomKeysLoaded();

		await expect(e2eRoom.decryptMessage(encryptedMessage('m1'))).resolves.toMatchObject({ msg: 'old message', e2e: 'done' });
	});

	it('decrypts the messages that arrived while it waited for the new key', async () => {
		const e2eRoom = makeRoom();
		await resetRoomKeyAndReceiveNewOne(e2eRoom);
		Messages.state.store(encryptedMessage('m1'));

		e2eRoom.setState('READY');

		await waitFor(() => expect(Messages.state.get('m1')).toMatchObject({ msg: 'old message', e2e: 'done' }));
	});
});

describe('E2ERoom.decrypt', () => {
	const encrypted = { algorithm: 'rc.v2.aes-sha2', kid: 'kid', iv: 'AAAAAAAAAAAAAAAAAAAAAA==', ciphertext: 'AAAA' } as const;

	const roomDecrypting = (payload: unknown) => {
		(Aes.decrypt as jest.Mock).mockResolvedValue(JSON.stringify(payload));
		const room = makeRoom();
		room.groupSessionKey = { algorithm: { name: 'AES-GCM' }, extractable: false, type: 'secret', usages: [] } as unknown as Aes.Key;
		return room;
	};

	const forged = { _id: 'forged-id', rid: 'other-room', u: { _id: 'victim', username: 'victim' }, ts: { $date: 1 }, t: 'uj', tmid: 'x' };

	beforeEach(() => jest.clearAllMocks());

	it('drops server-controlled fields from the decrypted payload', async () => {
		const room = roomDecrypting({ msg: 'hi', ...forged });

		expect(await room.decrypt(encrypted)).toEqual({ msg: 'hi' });
	});

	it('keeps msg, attachments, files and file', async () => {
		const content = { msg: 'hi', attachments: [{ title: 'a' }], files: [{ _id: 'f', name: 'n' }], file: { _id: 'f', name: 'n' } };
		const room = roomDecrypting({ ...content, ...forged });

		expect(await room.decrypt(encrypted)).toEqual(content);
	});

	it.each([
		['too short to hold a key id', 'short'],
		['missing its fields', { algorithm: 'rc.v2.aes-sha2', kid: '', iv: '', ciphertext: '' } as const],
		['misplacing the base64 padding', `${'k'.repeat(12)}====`],
	])('reports content %s as undecryptable instead of throwing', async (_, content) => {
		await expect(makeRoom().decrypt(content)).resolves.toEqual({ msg: 'E2E_indecipherable', decryptFailed: true });
	});

	it('maps the old text field to msg', async () => {
		const room = roomDecrypting({ text: 'old', ...forged });

		expect(await room.decrypt(encrypted)).toEqual({ msg: 'old' });
	});

	it('leaves the envelope intact when decrypting message content', async () => {
		const room = roomDecrypting({ msg: 'hi', ...forged });
		const envelope = { _id: 'm1', rid: 'room-1', u: { _id: 'u1', username: 'alice' }, ts: new Date(0), t: 'e2e', content: encrypted };

		const result = await room.decryptMessage({ ...envelope, e2e: 'pending' } as any);

		expect(result).toMatchObject({ _id: 'm1', rid: 'room-1', u: envelope.u, ts: envelope.ts, t: 'e2e', msg: 'hi', e2e: 'done' });
	});

	it('keeps the upload content and drops forged identity fields of an upload record', async () => {
		const upload = {
			type: 'image/png',
			typeGroup: 'image',
			name: 'cat.png',
			encryption: { key: { k: 'key' }, iv: 'iv' },
			hashes: { sha256: 'hash' },
		};
		const room = roomDecrypting({ ...upload, ...forged, path: '/evil', url: '/evil' });
		const record = { _id: 'f1', rid: 'room-1', path: '/real', content: encrypted };

		expect(await room.decryptContent(record as any)).toEqual({ _id: 'f1', rid: 'room-1', path: '/real', content: encrypted, ...upload });
	});

	it('drops message fields with an unexpected shape', async () => {
		const room = roomDecrypting({ msg: { match: 1 }, attachments: 'x', files: {}, file: [] });

		expect(await room.decrypt(encrypted)).toEqual({});
	});

	it('drops upload fields with an unexpected shape', async () => {
		const room = roomDecrypting({ type: 1, typeGroup: {}, name: [], encryption: 'k', hashes: [] });

		expect(await room.decrypt(encrypted, 'upload')).toEqual({});
	});

	it('does not apply message fields to an upload', async () => {
		const room = roomDecrypting({ msg: 'hi', name: 'a' });

		expect(await room.decrypt(encrypted, 'upload')).toEqual({ name: 'a' });
	});

	it('keeps the envelope and applies msg in the old-format payload', async () => {
		const room = roomDecrypting({ msg: 'hi', ...forged });
		const message = { _id: 'm1', rid: 'room-1', u: { _id: 'u1' }, t: 'e2e', msg: `kidkidkidkid${'A'.repeat(24)}` };

		const result = await room.decryptMessage(message as any);

		expect(result).toMatchObject({ _id: 'm1', rid: 'room-1', u: { _id: 'u1' }, t: 'e2e', msg: 'hi' });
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
