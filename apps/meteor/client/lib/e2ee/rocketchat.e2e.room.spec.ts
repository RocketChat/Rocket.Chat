import type { IMessage } from '@rocket.chat/core-typings';

import { createFakeMessage, createFakeSubscription } from '../../../tests/mocks/data';
import { Messages, Subscriptions } from '../../stores';
import { toSearchDoc } from '../e2eeSearch/toSearchDoc';
import { sdk } from '../SDKClient';
import * as Aes from './crypto/aes';
import { e2e } from './rocketchat.e2e';
import { E2ERoom } from './rocketchat.e2e.room';

jest.mock('./crypto/aes');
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

describe('E2ERoom old room keys', () => {
	afterEach(() => {
		jest.restoreAllMocks();
		Subscriptions.state.delete('subscription-1');
	});

	const startSlowLoad = () => {
		Subscriptions.state.store(
			createFakeSubscription({
				_id: 'subscription-1',
				rid: 'room-1',
				oldRoomKeys: [{ E2EKey: 'encrypted', ts: new Date(), e2eKeyId: 'older-key' }],
			}),
		);
		let finishDecrypt: () => void = () => undefined;
		jest.spyOn(E2ERoom.prototype, 'decryptSessionKey').mockReturnValueOnce(
			new Promise((resolve) => {
				finishDecrypt = () => resolve('older' as never);
			}),
		);
		const e2eRoom = makeRoom();
		const loaded = e2eRoom.decryptOldRoomKeys();
		return { e2eRoom, loaded, finishDecrypt };
	};

	it('does not bring back the old keys of a load that a room key reset overtook', async () => {
		const { e2eRoom, loaded, finishDecrypt } = startSlowLoad();

		e2eRoom.onRoomKeyReset('new-key');
		finishDecrypt();
		await loaded;

		expect(e2eRoom.oldKeys).toBeUndefined();
	});

	it('keeps the old keys of a load during which this user reset the room key: no other load follows', async () => {
		const { e2eRoom, loaded, finishDecrypt } = startSlowLoad();

		await e2eRoom.createNewGroupKey();
		finishDecrypt();
		await loaded;

		expect(e2eRoom.oldKeys).toMatchObject([{ e2eKeyId: 'older-key', E2EKey: 'older' }]);
	});

	it('loads the old room keys again at the READY after a room key reset, and waits for that load', async () => {
		jest.spyOn(E2ERoom.prototype, 'handshake').mockResolvedValue(undefined);
		jest.spyOn(E2ERoom.prototype, 'decryptPendingMessages').mockResolvedValue(undefined);
		jest.spyOn(E2ERoom.prototype, 'decryptSubscription').mockResolvedValue(undefined);
		const loads: Array<() => void> = [];
		const decryptOldRoomKeys = jest
			.spyOn(E2ERoom.prototype, 'decryptOldRoomKeys')
			.mockImplementation(() => new Promise<void>((resolve) => loads.push(resolve)));
		const e2eRoom = makeRoom();
		const seen: Promise<void>[] = [];
		e2eRoom.on('READY', () => seen.push(e2eRoom.whenOldRoomKeysLoaded()));

		e2eRoom.setState('KEYS_RECEIVED');
		e2eRoom.setState('READY');
		e2eRoom.onRoomKeyReset('new-key');
		e2eRoom.setState('KEYS_RECEIVED');
		e2eRoom.setState('READY');

		expect(decryptOldRoomKeys).toHaveBeenCalledTimes(2);
		loads[0]();
		const waited = jest.fn();
		void seen[1].then(waited);
		await Promise.resolve();
		expect(waited).not.toHaveBeenCalled();
		loads[1]();
		await seen[1];
		expect(waited).toHaveBeenCalled();
	});

	it('has all its keys only when the old ones are loaded too, also after a reset', async () => {
		const { e2eRoom, loaded, finishDecrypt } = startSlowLoad();
		e2eRoom.groupSessionKey = 'current' as never;
		expect(e2eRoom.hasAllRoomKeys()).toBe(false);

		finishDecrypt();
		await loaded;
		expect(e2eRoom.hasAllRoomKeys()).toBe(true);

		e2eRoom.onRoomKeyReset('new-key');
		e2eRoom.groupSessionKey = 'new' as never;
		expect(e2eRoom.hasAllRoomKeys()).toBe(false);
	});

	it('keeps the messages that failed because of a room key reset pending, and decrypts them with the next keys', async () => {
		jest.spyOn(E2ERoom.prototype, 'handshake').mockResolvedValue(undefined);
		jest.spyOn(E2ERoom.prototype, 'decryptSubscription').mockResolvedValue(undefined);
		jest.spyOn(E2ERoom.prototype, 'decryptOldRoomKeys').mockResolvedValue(undefined);
		const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
		const e2eRoom = makeRoom();
		let finishFirst: () => void = () => undefined;
		const first = new Promise<void>((resolve) => {
			finishFirst = resolve;
		});
		jest.spyOn(e2eRoom, 'decryptMessage').mockImplementation(async (message) => {
			const hasKey = e2eRoom.hasSessionKey();
			await first;
			return { ...message, e2e: 'done', ...(hasKey ? { msg: 'plain' } : { msg: 'failed', decryptFailed: true }) } as never;
		});
		const ids = ['pending-1', 'pending-2'];
		ids.forEach((_id) => Messages.state.store(createFakeMessage({ _id, rid: 'room-1', t: 'e2e', e2e: 'pending', msg: 'ciphertext' })));
		const becomeReady = () => {
			e2eRoom.groupSessionKey = 'key' as never;
			e2eRoom.setState('KEYS_RECEIVED');
			e2eRoom.setState('READY');
		};

		becomeReady();
		await settle();
		e2eRoom.onRoomKeyReset('new-key');
		finishFirst();
		await settle();
		expect(ids.map((id) => Messages.state.get(id))).toMatchObject([
			{ e2e: 'done', msg: 'plain' },
			{ e2e: 'pending', msg: 'ciphertext' },
		]);

		becomeReady();
		await settle();
		expect(ids.map((id) => Messages.state.get(id)?.msg)).toEqual(['plain', 'plain']);
		ids.forEach((id) => Messages.state.delete(id));
	});

	describe('messages that wait for a room key', () => {
		const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
		const pendingMessage = (_id: string) => createFakeMessage({ _id, rid: 'room-1', t: 'e2e', e2e: 'pending', msg: 'ciphertext' });

		const setup = () => {
			jest.spyOn(E2ERoom.prototype, 'handshake').mockResolvedValue(undefined);
			jest.spyOn(E2ERoom.prototype, 'decryptSubscription').mockResolvedValue(undefined);
			jest.spyOn(E2ERoom.prototype, 'decryptOldRoomKeys').mockResolvedValue(undefined);
			const e2eRoom = makeRoom();
			const becomeReady = async () => {
				e2eRoom.setState('KEYS_RECEIVED');
				e2eRoom.setState('READY');
				await settle();
			};
			return { e2eRoom, becomeReady };
		};

		afterEach(() => {
			Messages.state.replaceAll([]);
		});

		it('decrypts the messages that arrived after a room key reset when the new key comes', async () => {
			const { e2eRoom, becomeReady } = setup();
			jest.spyOn(e2eRoom, 'decryptMessage').mockImplementation(async (message) => ({ ...message, e2e: 'done', msg: 'plain' }) as never);
			await becomeReady();

			e2eRoom.onRoomKeyReset('new-key');
			Messages.state.store(pendingMessage('after-reset'));
			await becomeReady();

			expect(Messages.state.get('after-reset')).toMatchObject({ e2e: 'done', msg: 'plain' });
		});

		it('keeps what changed in the message list while the messages were being decrypted', async () => {
			const { e2eRoom, becomeReady } = setup();
			let finishDecrypt: () => void = () => undefined;
			const decrypting = new Promise<void>((resolve) => {
				finishDecrypt = resolve;
			});
			jest.spyOn(e2eRoom, 'decryptMessage').mockImplementation(async (message) => {
				await decrypting;
				return { ...message, e2e: 'done', msg: 'plain' } as never;
			});
			Messages.state.storeMany(['kept', 'edited', 'deleted'].map(pendingMessage));

			await becomeReady();
			Messages.state.store({ ...pendingMessage('edited'), e2e: 'done', msg: 'edited text' });
			Messages.state.delete('deleted');
			Messages.state.store(createFakeMessage({ _id: 'arrived', rid: 'room-1', msg: 'new message' }));
			finishDecrypt();
			await settle();

			expect(Messages.state.filter(() => true).map(({ _id, msg }) => [_id, msg])).toEqual([
				['kept', 'plain'],
				['edited', 'edited text'],
				['arrived', 'new message'],
			]);
		});

		it('decrypts a message that another update touched while it was being decrypted', async () => {
			const { e2eRoom, becomeReady } = setup();
			let finishDecrypt: () => void = () => undefined;
			const decrypting = new Promise<void>((resolve) => {
				finishDecrypt = resolve;
			});
			jest.spyOn(e2eRoom, 'decryptMessage').mockImplementation(async (message) => {
				await decrypting;
				return { ...message, e2e: 'done', msg: 'plain' } as never;
			});
			Messages.state.storeMany(['first', 'second'].map((_id) => ({ ...pendingMessage(_id), unread: true })));

			await becomeReady();
			Messages.state.update(
				() => true,
				({ unread: _, ...record }) => record,
			);
			finishDecrypt();
			await settle();

			for (const id of ['first', 'second']) {
				expect(Messages.state.get(id)).toMatchObject({ e2e: 'done', msg: 'plain' });
				expect(Messages.state.get(id)).not.toHaveProperty('unread');
			}
		});

		it('updates the message list once for all the messages that it decrypts', async () => {
			const { e2eRoom, becomeReady } = setup();
			jest.spyOn(e2eRoom, 'decryptMessage').mockImplementation(async (message) => ({ ...message, e2e: 'done', msg: 'plain' }) as never);
			Messages.state.storeMany(['first', 'second', 'third'].map(pendingMessage));
			const onUpdate = jest.fn();
			const unsubscribe = Messages.useStore.subscribe(onUpdate);

			await becomeReady();
			unsubscribe();

			expect(Messages.state.filter(({ msg }) => msg === 'plain')).toHaveLength(3);
			expect(onUpdate).toHaveBeenCalledTimes(1);
		});

		it('decrypts the other messages when the payload of one is malformed', async () => {
			const { e2eRoom, becomeReady } = setup();
			jest.spyOn(e2eRoom, 'decryptMessage').mockImplementation(async (message) => {
				if (message._id === 'malformed') throw new Error('malformed payload');
				return { ...message, e2e: 'done', msg: 'plain' } as never;
			});
			Messages.state.storeMany(['malformed', 'good'].map(pendingMessage));

			await becomeReady();

			expect(Messages.state.get('good')).toMatchObject({ e2e: 'done', msg: 'plain' });
		});
	});

	it.each([
		['before', true],
		['after', false],
	])(
		'decrypts the pending messages only with the keys of the last reset, when its READY comes %s the first load ends',
		async (_when, first) => {
			jest.spyOn(E2ERoom.prototype, 'handshake').mockResolvedValue(undefined);
			jest.spyOn(E2ERoom.prototype, 'decryptSubscription').mockResolvedValue(undefined);
			const decryptPending = jest.spyOn(E2ERoom.prototype, 'decryptPendingMessages').mockResolvedValue(undefined);
			const loads: Array<() => void> = [];
			jest.spyOn(E2ERoom.prototype, 'decryptOldRoomKeys').mockImplementation(() => new Promise<void>((resolve) => loads.push(resolve)));
			const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
			const e2eRoom = makeRoom();
			const becomeReady = () => {
				e2eRoom.setState('KEYS_RECEIVED');
				e2eRoom.setState('READY');
			};

			becomeReady();
			e2eRoom.onRoomKeyReset('new-key');
			if (first) becomeReady();
			loads[0]();
			await settle();
			if (!first) becomeReady();
			await settle();
			expect(decryptPending).not.toHaveBeenCalled();

			loads[1]();
			await settle();
			expect(decryptPending).toHaveBeenCalledTimes(1);
		},
	);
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
