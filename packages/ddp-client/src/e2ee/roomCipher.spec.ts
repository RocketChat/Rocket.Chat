import type { IMessage } from '@rocket.chat/core-typings';

import vectors from '../../__vectors__/vectors.json' with { type: 'json' };
import * as Aes from './crypto/aes.js';
import * as Rsa from './crypto/rsa.js';
import { PrefixedBase64 } from './prefixed.js';
import { RoomCipher } from './roomCipher.js';

const [, { privateKey: accountKey }] = vectors.backups;
const { n, e, kty, alg } = JSON.parse(accountKey);
const account = { privateKey: accountKey, publicKey: JSON.stringify({ n, e, kty, alg, ext: true, key_ops: ['encrypt'] }) };
const [roomV1, roomV2] = vectors.rooms;

const makeCipher = async () => {
	const privateKey = await Rsa.importPrivateKey(JSON.parse(account.privateKey));
	return new RoomCipher({ getPrivateKey: () => privateKey });
};

const encrypt = async (key: Aes.Key, payload: unknown) => {
	const { iv, ciphertext } = await Aes.encrypt(key, new TextEncoder().encode(JSON.stringify(payload)));
	const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
	return { algorithm: 'rc.v2.aes-sha2', kid: 'kid', iv: toBase64(iv), ciphertext: toBase64(ciphertext) } as const;
};

const makeCipherReading = async (payload: unknown) => {
	const cipher = await makeCipher();
	cipher.key = await Aes.generate();
	return { cipher, encrypted: await encrypt(cipher.key, payload) };
};

const makeMessage = (fields: object) =>
	({ _id: 'm1', rid: 'room-1', u: { _id: 'u1', username: 'alice' }, ts: new Date(0), t: 'e2e', msg: '', ...fields }) as unknown as IMessage;

const forged = { _id: 'forged-id', rid: 'other-room', u: { _id: 'victim', username: 'victim' }, ts: { $date: 1 }, t: 'uj', tmid: 'x' };

describe('RoomCipher keys', () => {
	it.each(vectors.rooms)('opens the room key $name and the messages written with it', async ({ wrapped, kid, messages }) => {
		const cipher = await makeCipher();

		expect(await cipher.importKey(wrapped)).toBe(true);
		expect(cipher.keyID).toBe(kid);

		for (const { content, plaintext } of messages) {
			const { msg, text } = JSON.parse(plaintext);
			const { content: decrypted } = await cipher.decrypt(content as Parameters<RoomCipher['decrypt']>[0]);
			expect(decrypted?.msg).toBe(msg ?? text);
		}
	});

	it('reads messages of a previous key after the room key changed', async () => {
		const cipher = await makeCipher();
		await cipher.importKey(roomV2.wrapped);
		const [{ content }] = roomV1.messages;
		expect(await cipher.decrypt(content as any)).toEqual({ failure: 'wrong-key' });

		await cipher.importOldKeys([
			{ e2eKeyId: 'broken', ts: new Date(), E2EKey: 'malformed' },
			{ e2eKeyId: roomV1.kid, ts: new Date(), E2EKey: roomV1.wrapped },
		]);

		expect(await cipher.decrypt(content as any)).toEqual({ content: { msg: 'hello' } });
	});

	it('uses the key ID of the room over the one in the wrapped key', async () => {
		const cipher = await makeCipher();
		await cipher.importKey(roomV2.wrapped, 'room-key-id');
		expect(cipher.keyID).toBe('room-key-id');
	});

	it('takes the ID of the key that replaces the current one', async () => {
		const cipher = await makeCipher();
		await cipher.importKey(roomV1.wrapped);
		await cipher.importKey(roomV2.wrapped);
		expect(cipher.keyID).toBe(roomV2.kid);
	});

	it('takes the ID of the room when the room and its key change together', async () => {
		const cipher = await makeCipher();
		await cipher.importKey(roomV1.wrapped, roomV1.kid);
		await cipher.importKey(roomV2.wrapped, roomV2.kid);
		expect(cipher.keyID).toBe(roomV2.kid);
	});

	it('keeps the ID of the room when a key with another ID replaces the current one', async () => {
		const cipher = await makeCipher();
		await cipher.importKey(roomV2.wrapped, 'room-key-id');
		await cipher.importKey(roomV1.wrapped, 'room-key-id');

		expect(cipher.keyID).toBe('room-key-id');
		expect(await cipher.decrypt(roomV1.messages[0].content as any)).toEqual({ content: { msg: 'hello' } });
	});

	it('accepts the same key twice at a time when its ID is not the one of the room', async () => {
		const cipher = await makeCipher();
		const imports = [cipher.importKey(roomV1.wrapped, 'room-key-id'), cipher.importKey(roomV1.wrapped, 'room-key-id')];

		expect(await Promise.all(imports)).toEqual([true, true]);
		expect(cipher.keyID).toBe('room-key-id');
	});

	it('does not use a key that the room replaced while it was being opened', async () => {
		const cipher = await makeCipher();
		const importing = cipher.importKey(roomV1.wrapped);
		cipher.discardKey(roomV2.kid);

		expect(await importing).toBe(false);
		expect(cipher.key).toBeNull();
		expect(await cipher.importKey(roomV2.wrapped)).toBe(true);
		expect(await cipher.decrypt(roomV2.messages[0].content as any)).toEqual({ content: expect.anything() });
	});

	it('accepts the new key when the room announces it while it is being opened', async () => {
		const cipher = await makeCipher();
		await cipher.importKey(roomV1.wrapped);
		const importing = cipher.importKey(roomV2.wrapped);
		cipher.discardKey(roomV2.kid);

		expect(await importing).toBe(true);
		expect(cipher.key).not.toBeNull();
	});

	it('keeps the current key when the new one is not a valid key', async () => {
		const cipher = await makeCipher();
		await cipher.importKey(roomV2.wrapped);
		const { exportedKey } = cipher;
		const publicKey = await Rsa.importPublicKey(JSON.parse(account.publicKey));
		const invalid = PrefixedBase64.encode(['a'.repeat(12), await Rsa.encrypt(publicKey, new TextEncoder().encode('{}'))]);

		expect(await cipher.importKey(invalid)).toBe(false);
		expect(cipher).toMatchObject({ keyID: roomV2.kid, exportedKey });
	});

	it('tells a key it cannot open from a malformed one', async () => {
		const onError = jest.fn();
		const locked = new RoomCipher({ getPrivateKey: () => undefined, onError });

		expect(await locked.importKey(roomV2.wrapped)).toBe(false);
		expect(onError).toHaveBeenCalledTimes(1);
		await expect(locked.importKey('malformed')).rejects.toThrow(RangeError);
	});

	it('stops reading after the key is discarded', async () => {
		const { cipher, encrypted } = await makeCipherReading({ msg: 'hi' });
		cipher.discardKey();
		expect(await cipher.decrypt(encrypted)).toEqual({ failure: 'missing-key' });
	});
});

describe('RoomCipher.decrypt', () => {
	it.each([
		['drops server-controlled fields', { msg: 'hi', ...forged }, 'message', { msg: 'hi' }],
		[
			'keeps msg, attachments, files and file',
			{ msg: 'hi', attachments: [{ title: 'a' }], files: [{ _id: 'f', name: 'n' }], file: { _id: 'f', name: 'n' } },
			'message',
			{ msg: 'hi', attachments: [{ title: 'a' }], files: [{ _id: 'f', name: 'n' }], file: { _id: 'f', name: 'n' } },
		],
		['maps the old text field to msg', { text: 'old', ...forged }, 'message', { msg: 'old' }],
		['drops message fields with an unexpected shape', { msg: { match: 1 }, attachments: 'x', files: {}, file: [] }, 'message', {}],
		['drops lists with items that are not objects', { attachments: [null], files: ['x'] }, 'message', {}],
		[
			'keeps the upload fields',
			{ type: 'image/png', typeGroup: 'image', name: 'a.png', encryption: { iv: 'iv' }, hashes: { sha256: 'hash' }, path: '/evil' },
			'upload',
			{ type: 'image/png', typeGroup: 'image', name: 'a.png', encryption: { iv: 'iv' }, hashes: { sha256: 'hash' } },
		],
		['drops upload fields with an unexpected shape', { type: 1, typeGroup: {}, name: [], encryption: 'k', hashes: [] }, 'upload', {}],
		['does not apply message fields to an upload', { msg: 'hi', name: 'a' }, 'upload', { name: 'a' }],
	] as const)('%s', async (_, payload, kind, content) => {
		const { cipher, encrypted } = await makeCipherReading(payload);
		expect(await cipher.decrypt(encrypted, kind)).toEqual({ content });
	});

	it('restores dates inside the content', async () => {
		const { cipher, encrypted } = await makeCipherReading({ attachments: [{ ts: { $date: 1000 } }] });
		expect(await cipher.decrypt(encrypted)).toEqual({ content: { attachments: [{ ts: new Date(1000) }] } });
	});

	it.each([['short'], [`${'k'.repeat(12)}====`], [{ algorithm: 'rc.v2.aes-sha2', kid: '', iv: '', ciphertext: '' } as const]])(
		'reports %j as malformed',
		async (content) => {
			expect(await (await makeCipher()).decrypt(content)).toEqual({ failure: 'malformed' });
		},
	);

	it('reports content that is not an object as malformed', async () => {
		const { cipher, encrypted } = await makeCipherReading('text');
		expect(await cipher.decrypt(encrypted)).toEqual({ failure: 'malformed' });
	});
});

describe('RoomCipher.decryptMessage', () => {
	it('keeps the envelope and adds the content', async () => {
		const { cipher, encrypted } = await makeCipherReading({ msg: 'hi', ...forged });
		const message = makeMessage({ content: encrypted });

		expect(await cipher.decryptMessage(message)).toEqual({ message: { ...message, msg: 'hi' } });
	});

	it('reads a message whose encrypted content is in msg', async () => {
		const cipher = await makeCipher();
		await cipher.importKey(roomV1.wrapped);
		const message = makeMessage({ msg: roomV1.messages[2].content });

		expect(await cipher.decryptMessage(message)).toEqual({ message: { ...message, msg: 'world' } });
	});

	it('leaves an unencrypted message as it is', async () => {
		const message = makeMessage({ t: undefined, msg: 'hello there' });
		expect(await (await makeCipher()).decryptMessage(message)).toEqual({ message });
	});

	it('returns the message as received when it cannot be decrypted', async () => {
		const message = makeMessage({ content: roomV2.messages[0].content });
		expect(await (await makeCipher()).decryptMessage(message)).toEqual({ message, failure: 'missing-key' });
	});

	const files = [
		{ type: 'file', fileId: 'f1', title: 'one' },
		{ type: 'file', fileId: 'f2', title: 'two' },
	];

	it('shows as removed only the file the server marked', async () => {
		const { cipher, encrypted } = await makeCipherReading({ attachments: [...files, { text: 'quote' }] });
		const removed = { type: 'removed-file', fileId: 'f1' };

		const { message } = await cipher.decryptMessage(makeMessage({ content: encrypted, attachments: [removed] }));

		expect(message.attachments).toEqual([removed, files[1], { text: 'quote' }]);
	});

	it('shows every file as removed when the mark names none', async () => {
		const { cipher, encrypted } = await makeCipherReading({ attachments: files });
		const removed = { type: 'removed-file' };

		const { message } = await cipher.decryptMessage(makeMessage({ content: encrypted, attachments: [removed] }));

		expect(message.attachments).toEqual([removed, removed]);
	});
});

describe('RoomCipher writing', () => {
	it('encrypts a message another member can read with the shared key', async () => {
		const [sender, receiver] = [await makeCipher(), await makeCipher()];
		await sender.createKey();
		const { msg, attachments } = { msg: 'olá 👋', attachments: [{ text: 'quote', ts: new Date(1000) }] };

		const sent = await sender.encryptMessage({ _id: 'm1', rid: 'room-1', msg, attachments });
		expect(sent).toEqual({ _id: 'm1', rid: 'room-1', t: 'e2e', e2e: 'pending', content: expect.objectContaining({ kid: sender.keyID }) });

		expect(await receiver.importKey(await sender.wrapKeyFor(account.publicKey))).toBe(true);
		const { message } = await receiver.decryptMessage(makeMessage(sent));
		expect(message).toMatchObject({ msg, attachments });
	});

	it('shares the previous keys it can open', async () => {
		const [owner, member] = [await makeCipher(), await makeCipher()];
		const ts = new Date();

		const exported = await owner.exportOldKeys([
			{ e2eKeyId: 'broken', ts, E2EKey: 'malformed' },
			{ e2eKeyId: roomV1.kid, ts, E2EKey: roomV1.wrapped },
		]);
		await member.importOldKeys(await owner.wrapOldKeysFor(account.publicKey, exported ?? []));

		expect(member.oldKeys).toHaveLength(1);
		expect(await member.decrypt(roomV1.messages[0].content as any)).toEqual({ content: { msg: 'hello' } });
	});

	it('labels a message with the key that encrypted it when the room changes its key meanwhile', async () => {
		const cipher = await makeCipher();
		const keyID = await cipher.createKey();
		const encrypting = cipher.encrypt({ msg: 'hi' });
		cipher.discardKey('next');
		expect(await encrypting).toMatchObject({ kid: keyID });
	});

	it('refuses to write or share without a room key', async () => {
		const cipher = await makeCipher();
		await expect(cipher.encrypt({ msg: 'hi' })).rejects.toThrow('No room key');
		await expect(cipher.wrapKeyFor(account.publicKey)).rejects.toThrow('No room key');
	});
});
