import net from 'node:net';

import { UserStatus } from '@rocket.chat/core-typings';
import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from '../../src/service/XMPPServerService.js';
import { XMPPServer } from '../../src/XMPPServer.js';

const settings = new Map<string, unknown>();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent = jest.fn();
	},
	License: { hasModule: async () => true },
	Settings: { get: async (key: string) => settings.get(key) },
	api: { broadcast: jest.fn() },
	Message: {},
	Room: {},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

jest.setTimeout(30000);

const freePort = (): Promise<number> =>
	new Promise((resolve, reject) => {
		const probe = net.createServer();
		probe.once('error', reject);
		probe.listen(0, '127.0.0.1', () => {
			const { port } = probe.address() as net.AddressInfo;
			probe.close(() => resolve(port));
		});
	});

const cursorOf = <T>(items: T[]) => ({ toArray: async () => items });

const waitFor = (check: () => boolean, timeoutMs = 15000): Promise<void> =>
	new Promise((resolve, reject) => {
		const started = Date.now();
		const timer = setInterval(() => {
			if (check()) {
				clearInterval(timer);
				resolve();
			} else if (Date.now() - started > timeoutMs) {
				clearInterval(timer);
				reject(new Error('Timed out'));
			}
		}, 25);
	});

describe('XMPPServerService: a local user whose username cannot be a JID', () => {
	const unaddressable = { _id: 'long-id', username: 'a'.repeat(1053), status: UserStatus.ONLINE };
	const bob = { _id: 'bob-id', username: 'bob', status: UserStatus.ONLINE };
	const users = [unaddressable, bob];

	const hostedA = { _id: 'room-a', t: 'c', xmppFederation: { version: 1, role: 'host-muc', muc: 'room-a@conference.a.localhost' } };
	const hostedB = { _id: 'room-b', t: 'c', xmppFederation: { version: 1, role: 'host-muc', muc: 'room-b@conference.a.localhost' } };
	const remoteC = { _id: 'room-c', t: 'p', xmppFederation: { version: 1, role: 'remote-muc', muc: 'team@conference.b.localhost' } };
	const dm = { _id: 'dm', t: 'd', uids: ['long-id', 'carol-id'], xmppFederation: { version: 1, role: 'dm', with: 'carol@b.localhost' } };
	const dmOfBob = {
		_id: 'dm-of-bob',
		t: 'd',
		uids: ['bob-id', 'carol-id'],
		xmppFederation: { version: 1, role: 'dm', with: 'carol@b.localhost' },
	};
	const membersByRoom: Record<string, string[]> = { 'room-a': ['long-id'], 'room-b': ['bob-id'], 'room-c': ['long-id', 'bob-id'] };

	const addLocalOccupant = jest.spyOn(XMPPServer.prototype, 'mucAddLocalOccupant');
	const joinRemoteRoom = jest.spyOn(XMPPServer.prototype, 'mucJoinRemoteRoom').mockResolvedValue();
	const sendPresence = jest.spyOn(XMPPServer.prototype, 'sendPresence').mockResolvedValue();
	const sendChatMessage = jest.spyOn(XMPPServer.prototype, 'sendChatMessage').mockResolvedValue();
	const broadcastMessage = jest.spyOn(XMPPServer.prototype, 'mucBroadcastMessage');
	const reportActivity = jest.spyOn(XMPPServer.prototype, 'reportActivity').mockResolvedValue();

	const settled: string[] = [];
	let service: XMPPServerService;

	beforeAll(async () => {
		mockModel('Users', {
			findByIds: (ids: string[]) => cursorOf(users.filter(({ _id }) => ids.includes(_id))),
			findOneById: async (id: string) => users.find(({ _id }) => _id === id) ?? null,
		});
		mockModel('Rooms', {
			findByXMPPRole: (role: string) => cursorOf(role === 'host-muc' ? [hostedA, hostedB] : [remoteC]),
			findOneById: async (id: string) => [hostedA, hostedB, remoteC, dm, dmOfBob].find(({ _id }) => _id === id) ?? null,
			findXMPPDirectMessagesByUserId: () => cursorOf([dm]),
		});
		const membersOf = (rid: string) => cursorOf((membersByRoom[rid] ?? []).map((_id) => ({ u: { _id } })));
		mockModel('Subscriptions', { findByRoomId: membersOf, findByRoomIdExceptBanned: membersOf });

		settings.set('XMPP_Server_Enabled', true);
		settings.set('XMPP_Server_Domain', 'a.localhost');
		settings.set('XMPP_Server_Port', await freePort());
		settings.set('XMPP_Server_Presence_Enabled', true);

		service = new XMPPServerService({ observeHandler: (event) => () => settled.push(event) });
		await service.started();
		if (!service.isRunning()) {
			throw new Error('The service did not start its XMPP listener');
		}
	});

	afterAll(async () => {
		await service.stopped();
		jest.restoreAllMocks();
	});

	it('restores every other hosted and remote room member when the service starts (addressing R13)', () => {
		expect(addLocalOccupant).toHaveBeenCalledTimes(1);
		expect(addLocalOccupant).toHaveBeenCalledWith(expect.objectContaining({ roomId: 'room-b', localJid: 'bob@a.localhost' }));
		expect(joinRemoteRoom).toHaveBeenCalledTimes(1);
		expect(joinRemoteRoom).toHaveBeenCalledWith(
			expect.objectContaining({ roomJid: remoteC.xmppFederation.muc, localJid: 'bob@a.localhost' }),
		);
	});

	it('sends no presence for them (addressing R13)', async () => {
		const { onEvent } = service as unknown as { onEvent: jest.Mock };
		const [, onPresence] = onEvent.mock.calls.find(([event]) => event === 'presence.status');

		await expect(onPresence({ user: unaddressable })).resolves.toBeUndefined();
		expect(sendPresence).not.toHaveBeenCalled();

		await onPresence({ user: bob });
		expect(sendPresence).toHaveBeenCalledWith(expect.objectContaining({ from: 'bob@a.localhost', to: 'carol@b.localhost' }));
	});

	it('relays none of their messages (addressing R13)', async () => {
		const message = { _id: 'msg', msg: 'hello' } as IMessage;

		await service.sendMessage(message, dm as unknown as IRoom, unaddressable as unknown as IUser);
		await service.sendMessage(message, hostedA as unknown as IRoom, unaddressable as unknown as IUser);

		expect(sendChatMessage).not.toHaveBeenCalled();
		expect(broadcastMessage).not.toHaveBeenCalled();
	});

	it('sends no chat state for them (addressing R13)', async () => {
		const { onEvent } = service as unknown as { onEvent: jest.Mock };
		const [, onActivity] = onEvent.mock.calls.find(([event]) => event === 'room.user-activity');
		const { warn } = (service as unknown as { logger: { warn: jest.Mock } }).logger;
		warn.mockClear();

		for (const rid of ['dm', 'room-a', 'room-c']) {
			await onActivity({ rid, uid: unaddressable._id, activities: ['user-typing'] });
		}
		await waitFor(() => settled.length === 3);

		expect(reportActivity).not.toHaveBeenCalled();
		expect(warn).toHaveBeenCalledTimes(3);
		expect(warn).toHaveBeenCalledWith(expect.objectContaining({ user: unaddressable._id }));

		await onActivity({ rid: 'dm-of-bob', uid: bob._id, activities: ['user-typing'] });
		await waitFor(() => settled.length === 4);
		expect(reportActivity).toHaveBeenCalledWith({ kind: 'dm', userJid: 'bob@a.localhost', partnerJid: 'carol@b.localhost', typing: true });
	});
});
