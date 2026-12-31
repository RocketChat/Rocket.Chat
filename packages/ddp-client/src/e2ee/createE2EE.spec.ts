import type { IE2EEMessage, IMessage, IRoom } from '@rocket.chat/core-typings';

import { FakeServer, asReceived, createDevice, messageFrom, roomReady, until } from '../../__vectors__/fakeServer';
import { createE2EE } from './createE2EE';
import type { E2ESubscription } from './dependencies';
import { E2EMemoryRecords } from './memoryRecords';
import type { E2ERoom } from './room';
import type { E2ESession } from './session';

describe('createE2EE', () => {
	const sessions: { stopClient(): Promise<void> }[] = [];
	const start = (server: FakeServer, userId: string, stored?: ReturnType<typeof createDevice>['stored']) => {
		const device = createDevice({ createE2EE, E2EMemoryRecords }, server, userId, stored);
		sessions.push(device.e2ee);
		return device;
	};

	beforeEach(() => {
		// Only the interval that hands out the keys: the crypto and the server need the real timers.
		jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick', 'queueMicrotask', 'Date', 'performance'] });
	});

	afterEach(async () => {
		await Promise.all(sessions.splice(0).map((session) => session.stopClient()));
		jest.useRealTimers();
	});

	it('lets two new accounts read each other, one of them joining later', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const alice = start(server, 'alice');
		await alice.e2ee.startClient('alice');
		expect(alice.e2ee.getState()).toBe('SAVE_PASSWORD');

		const aliceRoom = await roomReady(alice.e2ee);
		const first = asReceived(await aliceRoom.encryptMessage(messageFrom('alice', 'hello')));
		expect(JSON.stringify(first)).not.toContain('"hello"');

		server.addMember('bob');
		const bob = start(server, 'bob');
		await bob.e2ee.startClient('bob');
		server.push();
		await until(() => {
			jest.advanceTimersByTime(10_000);
			return bob.records.getSubscription('room')?.E2EKey;
		});

		const bobRoom = await roomReady(bob.e2ee);
		await expect(bob.e2ee.decryptMessage(first)).resolves.toMatchObject({ msg: 'hello', e2e: 'done' });

		const reply = asReceived(await bobRoom.encryptMessage(messageFrom('bob', 'hi')));
		await expect(alice.e2ee.decryptMessage(reply)).resolves.toMatchObject({ msg: 'hi', e2e: 'done' });
	});

	it('reads the old messages on a new device with the password of the account', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const phone = start(server, 'alice');
		await phone.e2ee.startClient('alice');
		const message = asReceived(await (await roomReady(phone.e2ee)).encryptMessage(messageFrom('alice', 'hello')));
		const password = await phone.e2ee.getPasswordToSave();

		const laptop = start(server, 'alice');
		await laptop.e2ee.startClient('alice');
		expect(laptop.e2ee.getState()).toBe('ENTER_PASSWORD');
		await expect(laptop.e2ee.unlock('wrong')).rejects.toBeDefined();
		await expect(laptop.e2ee.unlock(String(password))).resolves.toBe(true);

		await roomReady(laptop.e2ee);
		await expect(laptop.e2ee.decryptMessage(message)).resolves.toMatchObject({ msg: 'hello', e2e: 'done' });
	});

	it('leaves an upload with malformed encrypted content as it is', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee } = start(server, 'alice');
		await e2ee.startClient('alice');
		await roomReady(e2ee);

		const upload = { _id: 'f1', rid: 'room', name: 'file', content: { algorithm: 'rc.v2.aes-sha2', ciphertext: 'AAAA' } } as any;

		await expect(e2ee.decryptFileContent({ ...upload })).resolves.toEqual(upload);
	});

	describe('a message to send or received', () => {
		const pattern = '[0-9a-zA-Z-_.]+';

		const startReady = async () => {
			const server = new FakeServer();
			server.addMember('alice');
			const device = start(server, 'alice');
			await device.e2ee.startClient('alice');
			await roomReady(device.e2ee);
			return device;
		};

		it('is encrypted with its mentions readable, and decrypted back', async () => {
			const { e2ee } = await startReady();

			const sent = (await e2ee.encryptMessageToSend(messageFrom('alice', 'secret for @bob'), { mentionPattern: pattern })) as IE2EEMessage;

			expect(sent).toMatchObject({ t: 'e2e', e2eMentions: { e2eUserMentions: ['@bob'], e2eChannelMentions: [] } });
			expect(JSON.stringify(sent.content)).not.toContain('secret');
			await expect(e2ee.decryptReceivedMessage(asReceived(sent))).resolves.toMatchObject({ msg: 'secret for @bob', e2e: 'done' });
		});

		it('keeps the mentions encrypted without a pattern', async () => {
			const { e2ee } = await startReady();

			const sent = await e2ee.encryptMessageToSend(messageFrom('alice', 'hi @bob'));

			expect(sent.t).toBe('e2e');
			expect(sent.e2eMentions).toBeUndefined();
		});

		it('is sent as it is when it is a command', async () => {
			const { e2ee } = await startReady();
			const command = messageFrom('alice', '/help');

			expect(await e2ee.encryptMessageToSend(command)).toBe(command);
		});

		it('is left as it is once the encryption of the room is off', async () => {
			const { e2ee, records } = await startReady();
			records.setRooms({ ...(records.getRoom('room') as IRoom), encrypted: false });
			const message = messageFrom('alice', 'hello');

			expect(await e2ee.canDecrypt('room')).toBe(false);
			expect(await e2ee.encryptMessageToSend(message)).toBe(message);
			expect(await e2ee.decryptReceivedMessage(message)).toBe(message);
		});

		it('is encrypted in an encrypted room that was paused', async () => {
			const { e2ee } = await startReady();
			((await roomReady(e2ee)) as unknown as E2ERoom).pause();

			expect((await e2ee.encryptMessageToSend(messageFrom('alice', 'hello'))).t).toBe('e2e');
		});

		it('is left as it is when the encryption is turned off while it is sent', async () => {
			const { e2ee, records } = await startReady();
			const room = records.getRoom('room') as IRoom;
			jest
				.spyOn(records, 'getRoom')
				.mockReturnValueOnce(room)
				.mockReturnValue({ ...room, encrypted: false });
			const message = messageFrom('alice', 'hello');

			expect(await e2ee.encryptMessageToSend(message)).toBe(message);
		});

		it('is left as it is while the key of the room is missing', async () => {
			const server = new FakeServer();
			server.addMember('alice');
			const alice = start(server, 'alice');
			await alice.e2ee.startClient('alice');
			await roomReady(alice.e2ee);
			const received = asReceived((await alice.e2ee.encryptMessageToSend(messageFrom('alice', 'hello'))) as IE2EEMessage);

			server.addMember('bob');
			const bob = start(server, 'bob');
			await bob.e2ee.startClient('bob');
			expect(await bob.e2ee.getInstanceByRoomId('room')).not.toBeNull();

			expect(await bob.e2ee.canDecrypt('room')).toBe(false);
			expect(await bob.e2ee.decryptReceivedMessage(received)).toBe(received);
		});

		it('is left as it is without a session', async () => {
			const server = new FakeServer();
			server.addMember('alice');
			const { e2ee } = start(server, 'alice');
			const message = messageFrom('alice', 'hello');

			expect(await e2ee.canDecrypt('room')).toBe(false);
			expect(await e2ee.encryptMessageToSend(message)).toBe(message);
			expect(await e2ee.decryptReceivedMessage(message)).toBe(message);
		});

		it('is not sent readable when the session ends before the room is known', async () => {
			const { e2ee, records } = await startReady();
			records.remove('room');

			const sending = e2ee.encryptMessageToSend(messageFrom('alice', 'hello'));
			void e2ee.stopClient();

			await expect(sending).rejects.toThrow('session ended');
		});

		it('is not sent readable when the room is gone meanwhile', async () => {
			const { e2ee, records } = await startReady();

			const sending = e2ee.encryptMessageToSend(messageFrom('alice', 'hello'));
			records.remove('room');

			await expect(sending).rejects.toThrow('room of the message is gone');
		});

		it('is decrypted inside the message that tells it was pinned', async () => {
			const { e2ee } = await startReady();
			const { content } = (await e2ee.encryptMessageToSend(messageFrom('alice', 'pinned'))) as IE2EEMessage;
			const pinned = { ...messageFrom('alice', ''), t: 'message_pinned_e2e', attachments: [{ content }] } as unknown as IMessage;

			await expect(e2ee.decryptReceivedMessage(pinned)).resolves.toMatchObject({ attachments: [{ text: 'pinned' }] });
		});
	});

	it('describes a message that it has no key for', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee } = start(server, 'alice');
		await e2ee.startClient('alice');
		const room = await roomReady(e2ee);
		expect(room.isReady()).toBe(true);

		const otherServer = new FakeServer();
		otherServer.addMember('mallory');
		const other = start(otherServer, 'mallory');
		await other.e2ee.startClient('mallory');
		const unreadable = asReceived(await (await roomReady(other.e2ee)).encryptMessage(messageFrom('mallory', 'hello')));

		await expect(e2ee.decryptMessage(unreadable)).resolves.toMatchObject({ msg: 'failed: wrong-key', decryptFailure: 'wrong-key' });
	});

	it('stops when another account logs in, and not when its own account does', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee, setUid, stored } = start(server, 'alice');
		stored.set('publicKey', 'kept until the session starts');
		setUid('alice');
		expect(stored.size).toBe(1);
		await e2ee.startClient('alice');

		setUid('alice');
		expect(e2ee.getState()).toBe('SAVE_PASSWORD');

		setUid('bob');
		await until(() => !stored.size);
		expect(e2ee.privateKey).toBeUndefined();
	});

	it('keeps the keys on the device when the session closes', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee, stored } = start(server, 'alice');
		await e2ee.startClient('alice');

		e2ee.closeClient();
		expect(e2ee.privateKey).toBeUndefined();
		expect(stored.size).toBe(3);

		await e2ee.startClient('alice');
		expect(e2ee.getState()).toBe('SAVE_PASSWORD');
	});

	it('keeps the keys on the device when the session closes during a start', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee, stored } = start(server, 'alice');
		await e2ee.startClient('alice');
		e2ee.closeClient();
		const keys = new Map(stored);

		const getStoredKeys = jest.spyOn(e2ee as E2ESession, 'getStoredKeys').mockImplementationOnce(async () => {
			e2ee.closeClient();
			return { public_key: keys.get('publicKey') ?? null, private_key: keys.get('privateKey') ?? null };
		});
		await e2ee.startClient('alice');

		expect(getStoredKeys).toHaveBeenCalledTimes(1);
		expect(stored).toEqual(keys);
	});

	it('does not give the keys left by one account to another with no keys', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		server.addMember('bob');
		const alice = start(server, 'alice');
		await alice.e2ee.startClient('alice');
		const bob = start(server, 'bob');
		alice.stored.forEach((value, key) => bob.stored.set(key, value));

		await bob.e2ee.startClient('bob');

		expect(server.users.bob.public_key).toBeTruthy();
		expect(server.users.bob.public_key).not.toBe(server.users.alice.public_key);
	});

	it('can start again when the new keys could not be sent', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee } = start(server, 'alice');
		server.failNext('setUserPublicAndPrivateKeys');

		await expect(e2ee.startClient('alice')).rejects.toThrow('network');
		expect(e2ee.getState()).toBe('ERROR');

		await e2ee.startClient('alice');
		expect(e2ee.getState()).toBe('SAVE_PASSWORD');
		await roomReady(e2ee);
	});

	it('follows the other rooms when the room of a subscription has not arrived', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee, records } = start(server, 'alice');
		records.setSubscriptions({ _id: 'sub-late', rid: 'late', t: 'p', encrypted: true } as unknown as E2ESubscription);

		await e2ee.startClient('alice');
		await roomReady(e2ee);
		const late = e2ee.getInstanceByRoomId('late');
		const never = e2ee.getInstanceByRoomId('never');
		records.setRooms({ _id: 'late', t: 'p', encrypted: true } as unknown as IRoom);
		await expect(late).resolves.toMatchObject({ roomId: 'late' });

		await e2ee.stopClient();
		await expect(never).resolves.toBeNull();
	});

	it('keeps the room key when another one is suggested', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee, records } = start(server, 'alice');
		await e2ee.startClient('alice');
		const room = await roomReady(e2ee);
		await until(() => records.getSubscription('room')?.E2EKey);
		const importSuggestedKey = jest.spyOn(room as unknown as E2ERoom, 'importSuggestedKey');

		const subscription = records.getSubscription('room') as E2ESubscription;
		await (e2ee as E2ESession).onSubscriptionChanged({ ...subscription, E2ESuggestedKey: 'another key' });
		expect(importSuggestedKey).not.toHaveBeenCalled();

		await (e2ee as E2ESession).onSubscriptionChanged({ ...subscription, E2EKey: undefined, E2ESuggestedKey: 'another key' });
		expect(importSuggestedKey).toHaveBeenCalledTimes(1);
	});

	/** Starts a session with what the device stored, as a reload does, and gives its room time to get ready. */
	const reload = async (server: FakeServer, { e2ee, stored }: ReturnType<typeof createDevice>) => {
		e2ee.closeClient();
		const reloaded = start(server, 'alice', stored);
		await reloaded.e2ee.startClient('alice');
		await until(async () => (await reloaded.e2ee.getInstanceByRoomId('room'))?.isReady(), 1_000).catch(() => undefined);
		return reloaded.e2ee;
	};

	it('keeps a private key that is not the pair of the public key on the server, since only it opens the room key', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const alice = start(server, 'alice');
		await alice.e2ee.startClient('alice');
		const room = await roomReady(alice.e2ee);
		await until(() => alice.records.getSubscription('room')?.E2EKey);
		const message = asReceived(await room.encryptMessage(messageFrom('alice', 'hello')));

		// What the server has when another device created its keys at the same time.
		const otherServer = new FakeServer();
		otherServer.addMember('alice');
		await start(otherServer, 'alice').e2ee.startClient('alice');
		Object.assign(server.users.alice, otherServer.users.alice);

		const reloaded = await reload(server, alice);

		await expect(reloaded.decryptMessage(message)).resolves.toMatchObject({ msg: 'hello', e2e: 'done' });
	});

	// This problem is older than #44802. Whoever fixes it removes the `failing` mark.
	it.failing('leaves the same key pair on the device and on the server when two tabs create the first keys', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const tab1 = start(server, 'alice');

		// Tab 2 learns that the user has no keys, and goes on only after tab 1 has stored its own.
		const rest = server.restFor('alice');
		const answer = Promise.withResolvers<void>();
		const get = jest.fn(rest.get).mockImplementationOnce(async (path, params) => {
			const keys = { ...((await rest.get(path, params)) as object) };
			await answer.promise;
			return keys;
		});
		jest.spyOn(server, 'restFor').mockReturnValueOnce({ ...rest, get });
		const tab2 = start(server, 'alice', tab1.stored);
		const startOfTab2 = tab2.e2ee.startClient('alice').catch(() => undefined);
		await tab1.e2ee.startClient('alice');
		answer.resolve();
		await startOfTab2;

		expect(tab1.stored.get('publicKey')).toBe(server.users.alice.public_key);
	});

	// This problem is older than #44802. Whoever fixes it removes the `failing` mark.
	it.failing('lets the creator of a room use it after a reload when the first room key did not reach the server', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const alice = start(server, 'alice');
		server.failNext('updateGroupKey');
		await alice.e2ee.startClient('alice');
		await until(async () => {
			const room = (await alice.e2ee.getInstanceByRoomId('room')) as unknown as E2ERoom;
			return room.getState() === 'ERROR' || room.isReady();
		});

		const reloaded = await reload(server, alice);

		expect((await reloaded.getInstanceByRoomId('room'))?.isReady()).toBe(true);
	});

	it('removes the keys from the device when the account logs out', async () => {
		const server = new FakeServer();
		server.addMember('alice');
		const { e2ee, logout, stored } = start(server, 'alice');
		await e2ee.startClient('alice');
		expect(stored.size).toBe(3);

		logout();
		await until(() => !stored.size);

		expect(e2ee.getState()).toBe('DISABLED');
		expect(e2ee.privateKey).toBeUndefined();
	});
});

describe('E2EMemoryRecords', () => {
	it('replaces the last message and tells who follows the subscriptions', () => {
		const records = new E2EMemoryRecords();
		const lastMessage = messageFrom('alice', 'encrypted');
		records.setSubscriptions({ rid: 'room', lastMessage } as E2ESubscription);
		const onChange = jest.fn();
		records.onSubscriptionsChange(onChange);

		records.updateLastMessage('room', (current) => current);
		expect(onChange).not.toHaveBeenCalled();

		records.updateLastMessage('room', (current) => ({ ...current, msg: 'decrypted' }));
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(records.getSubscription('room')?.lastMessage?.msg).toBe('decrypted');
	});

	it('fills what the server sends in the room only', () => {
		const records = new E2EMemoryRecords();
		records.setSubscriptions({ rid: 'room' } as E2ESubscription);
		records.setRooms({ _id: 'room', encrypted: true, lastMessage: messageFrom('alice', 'one') } as IRoom);
		expect(records.getSubscription('room')).toMatchObject({ encrypted: true, lastMessage: { msg: 'one' } });

		records.updateLastMessage('room', (current) => ({ ...current, msg: 'decrypted' }));
		expect(records.filterSubscriptions((sub) => !!sub.encrypted)).toMatchObject([{ lastMessage: { msg: 'decrypted' } }]);

		records.setRooms({ _id: 'room', encrypted: false, lastMessage: messageFrom('alice', 'two') } as IRoom);
		expect(records.getSubscription('room')).toMatchObject({ encrypted: false, lastMessage: { msg: 'two' } });
	});

	it('gives no last message once the room has none', () => {
		const records = new E2EMemoryRecords();
		records.setSubscriptions({ rid: 'room' } as E2ESubscription);
		records.setRooms({ _id: 'room', lastMessage: messageFrom('alice', 'one') } as IRoom);
		records.updateLastMessage('room', (current) => ({ ...current, msg: 'decrypted' }));

		records.setRooms({ _id: 'room' } as IRoom);
		const update = jest.fn();
		records.updateLastMessage('room', update);

		expect(records.getSubscription('room')?.lastMessage).toBeUndefined();
		expect(update).not.toHaveBeenCalled();
	});

	it('forgets a room and everything', () => {
		const records = new E2EMemoryRecords();
		records.setRooms({ _id: 'a' } as IRoom, { _id: 'b' } as IRoom);
		records.setSubscriptions({ rid: 'a' } as E2ESubscription);

		records.remove('a');
		expect(records.filterRooms(() => true)).toEqual([{ _id: 'b' }]);
		expect(records.getSubscription('a')).toBeUndefined();

		records.clear();
		expect(records.filterRooms(() => true)).toEqual([]);
	});
});
