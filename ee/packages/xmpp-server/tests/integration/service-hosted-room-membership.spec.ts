import net from 'node:net';

import { Message } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';

import type { XMPPServerEventMap } from '../../src/events';
import { XMPPServerService } from '../../src/service/XMPPServerService';
import type { XMPPServer } from '../../src/XMPPServer';

const settings = new Map<string, unknown>();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent = jest.fn();
	},
	License: { hasModule: async () => true },
	Settings: { get: async (key: string) => settings.get(key) },
	api: { broadcast: jest.fn() },
	Message: { updateMessage: jest.fn(), saveMessageFromFederation: jest.fn() },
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

describe('XMPPServerService: membership of a hosted room', () => {
	const users = [
		{ _id: 'bob-id', username: 'bob' },
		{ _id: 'carol-id', username: 'carol' },
		{ _id: 'dave-id', username: 'dave' },
		{ _id: 'frank-id', username: 'frank' },
	];
	const hosted = { _id: 'rid', t: 'c', xmppFederation: { version: 1, role: 'host-muc', muc: 'team@conference.a.localhost' } };
	const members = ['bob-id', 'carol-id', 'dave-id', 'frank-id'];
	const remoteAuthors = [
		{ _id: 'alice-id', username: 'alice@b.localhost', xmppFederation: { version: 1, origin: 'b.localhost' } },
		{ _id: 'erin-id', username: 'erin@b.localhost', xmppFederation: { version: 1, origin: 'b.localhost' } },
	];
	const banned = new Set(['dave-id', 'alice-id']);
	let original: { _id: string; rid: string; msg: string; u: { _id: string } } | null = null;

	let service: XMPPServerService;
	let server: XMPPServer;
	let settle: ((outcome: 'ok' | 'error') => void) | undefined;
	const nicks = () => server.listMucOccupants('team')?.map((occupant) => occupant.nick);

	/** Hands the service a groupchat message the room accepted, and waits until it has handled it. */
	const receive = (event: Omit<XMPPServerEventMap['muc.messageReceived'], 'raw'>) =>
		new Promise<'ok' | 'error'>((resolve) => {
			settle = resolve;
			(server as unknown as { emitter: { emit: (type: string, event: unknown) => void } }).emitter.emit('muc.messageReceived', event);
		});

	const switchXMPP = async (enabled: boolean) => {
		const [, onSettingChanged] = (service as unknown as { onEvent: jest.Mock }).onEvent.mock.calls.find(
			([event]) => event === 'watch.settings',
		);
		settings.set('XMPP_Server_Enabled', enabled);
		await onSettingChanged({ setting: { _id: 'XMPP_Server_Enabled' } });
		server = (service as unknown as { server: XMPPServer }).server;
	};

	beforeAll(async () => {
		mockModel('Users', {
			findByIds: (ids: string[]) => cursorOf(users.filter(({ _id }) => ids.includes(_id))),
			findOneByUsername: async (name: string) => remoteAuthors.find(({ username }) => username === name) ?? null,
			findOneById: async (id: string) => users.find(({ _id }) => _id === id) ?? null,
			upsertXMPPUser: async (jid: string) => remoteAuthors.find(({ username }) => username === jid) ?? null,
		});
		mockModel('Rooms', {
			findByXMPPRole: (role: string) => cursorOf(role === 'host-muc' ? [hosted] : []),
			findOneById: async (id: string) => (id === hosted._id ? hosted : null),
			findOneByXMPPMucJid: async (jid: string) => (jid === hosted.xmppFederation.muc ? hosted : null),
			findXMPPDirectMessagesByUserId: () => cursorOf([]),
		});
		mockModel('Messages', {
			findOneByFederationId: async () => null,
			findOneById: async () => original,
		});
		mockModel('Subscriptions', {
			findByRoomId: () => cursorOf(members.map((_id) => ({ u: { _id } }))),
			findByRoomIdExceptBanned: () => cursorOf(members.filter((_id) => !banned.has(_id)).map((_id) => ({ u: { _id } }))),
			findOneByRoomIdAndUserId: async (_rid: string, userId: string) => ({
				_id: `sub-${userId}`,
				...(banned.has(userId) && { status: 'BANNED' }),
			}),
		});

		settings.set('XMPP_Server_Enabled', true);
		settings.set('XMPP_Server_Domain', 'a.localhost');
		settings.set('XMPP_Server_Port', await freePort());
		settings.set('XMPP_Server_MUC_Subdomain', 'conference');
		settings.set('XMPP_Server_Message_Id_Secret', 'secret');

		service = new XMPPServerService({ observeHandler: () => (outcome) => settle?.(outcome) });
		await service.started();
		if (!service.isRunning()) {
			throw new Error('The service did not start its XMPP listener');
		}
		server = (service as unknown as { server: XMPPServer }).server;
	});

	afterAll(async () => {
		await service.stopped();
		jest.restoreAllMocks();
	});

	it('restores no banned member as an occupant when the service starts (R20)', () => {
		expect(nicks()).toEqual(['bob', 'carol', 'frank']);
	});

	it('removes a Rocket.Chat member banned from the room from its occupants (R20)', async () => {
		banned.add('bob-id');
		await service.banFromHostedRoom('rid', 'bob-id');
		expect(nicks()).toEqual(['carol', 'frank']);
	});

	it.each([
		{ outcome: 'applies', state: 'not banned', author: 'erin', updates: 1 },
		{ outcome: 'does not apply', state: 'banned', author: 'alice', updates: 0 },
	])('$outcome a correction from an occupant $state from the room (R20)', async ({ author, updates }) => {
		jest.mocked(Message.updateMessage).mockClear();
		jest.mocked(Message.saveMessageFromFederation).mockClear();
		original = { _id: 'msg-id', rid: 'rid', msg: 'before', u: { _id: `${author}-id` } };

		await expect(
			receive({ roomId: 'team', fromNick: author, fromJid: `${author}@b.localhost/pc`, body: 'after', id: 'fix-1', replaceId: 'first-1' }),
		).resolves.toBe('ok');
		expect(Message.updateMessage).toHaveBeenCalledTimes(updates);
		expect(Message.saveMessageFromFederation).not.toHaveBeenCalled();
	});

	it('keeps out members banned while XMPP was off once it is on again (configuration-and-lifecycle R16)', async () => {
		const admits = (occupantJid: string) =>
			(
				service as unknown as { authorizeMucJoin: (mucDomain: string, params: { roomId: string; occupantJid: string }) => Promise<unknown> }
			).authorizeMucJoin('conference.a.localhost', { roomId: 'team', occupantJid });
		expect(nicks()).toContain('carol');
		await expect(admits('erin@b.localhost/pc')).resolves.toEqual({ allow: true });

		await switchXMPP(false);
		expect(service.isRunning()).toBe(false);
		banned.add('carol-id').add('erin-id');
		await switchXMPP(true);

		expect(nicks()).toContain('frank');
		expect(nicks()).not.toContain('carol');
		await expect(admits('erin@b.localhost/pc')).resolves.toEqual({ allow: false, reason: 'banned' });
	});

	it('leaves out a member removed while XMPP was off once it is on again (configuration-and-lifecycle R16)', async () => {
		expect(nicks()).toContain('frank');

		await switchXMPP(false);
		members.splice(members.indexOf('frank-id'), 1);
		await switchXMPP(true);

		expect(nicks()).toBeDefined();
		expect(nicks()).not.toContain('frank');
	});

	it('unregisters the room when it is deleted (R21)', async () => {
		await service.destroyHostedRoom('rid');
		expect(nicks()).toBeUndefined();
	});
});
