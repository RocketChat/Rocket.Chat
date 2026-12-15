import net from 'node:net';

import { Message, Room } from '@rocket.chat/core-services';
import type { IRoom } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServer } from '../../src/XMPPServer';
import { escapeLocalpart } from '../../src/jid/escaping';
import type { Logger } from '../../src/logger';
import type { XmppDnsResolver } from '../../src/s2s/dnsResolver';
import { XMPPServerService } from '../../src/service/XMPPServerService';

const settings = new Map<string, unknown>();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent = jest.fn();
	},
	License: { hasModule: async () => true },
	Settings: { get: async (key: string) => settings.get(key) },
	api: { broadcast: jest.fn() },
	Message: { saveSystemMessage: jest.fn() },
	Room: { addUserToRoom: jest.fn(), create: jest.fn(), eraseRoomAs: jest.fn(), removeUserFromRoom: jest.fn() },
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

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const freePort = (): Promise<number> =>
	new Promise((resolve, reject) => {
		const probe = net.createServer();
		probe.once('error', reject);
		probe.listen(0, '127.0.0.1', () => {
			const { port } = probe.address() as net.AddressInfo;
			probe.close(() => resolve(port));
		});
	});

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

describe('XMPPServerService: invitations', () => {
	const mockRoom = jest.mocked(Room);
	const roomJid = 'team@conference.b.localhost';
	const localUser = { _id: 'alice-id', username: 'alice' };
	const inviter = { _id: 'bob-id', username: 'bob@b.localhost' };
	const remoteUser = { _id: 'carol-id', username: 'carol@c.localhost', federated: true };
	let roomWithThatJid: Partial<IRoom> | null = null;
	const upsertXMPPUser = jest.fn(async () => inviter);
	const findUserById = jest.fn(async (_id: string): Promise<unknown> => null);
	const findRoomById = jest.fn(async (_id: string): Promise<unknown> => null);
	const setJoinCodeById = jest.fn(async () => undefined);
	const findOneLocalByUsernameIgnoringCase = jest.fn(
		async (username: string) =>
			[localUser, remoteUser].find((user) => !user.federated && user.username.toLowerCase() === username.toLowerCase()) ?? null,
	);

	beforeAll(() => {
		mockModel('Users', {
			findOneLocalByUsernameIgnoringCase,
			findOneById: findUserById,
			upsertXMPPUser,
		});
		mockModel('Rooms', {
			findByXMPPRole: () => ({ toArray: async () => [] }),
			findOneByXMPPMucJid: async () => roomWithThatJid,
			findOneById: findRoomById,
			setJoinCodeById,
		});
	});

	const ports = new Map<string, number>();
	const resolver: XmppDnsResolver = async (domain) => [
		{ host: '127.0.0.1', port: ports.get(domain.replace(/^conference\./, '')) as number },
	];
	const settled: { event: string; outcome: string }[] = [];
	let service: XMPPServerService;
	let peer: XMPPServer;

	beforeAll(async () => {
		const servicePort = await freePort();
		ports.set('a.localhost', servicePort);
		settings.set('XMPP_Server_Enabled', true);
		settings.set('XMPP_Server_Domain', 'a.localhost');
		settings.set('XMPP_Server_Port', servicePort);

		service = new XMPPServerService({
			resolver,
			observeHandler: (event) => (outcome) => settled.push({ event, outcome }),
		});
		await service.started();
		if (!service.isRunning()) {
			throw new Error('The service did not start its XMPP listener');
		}

		peer = new XMPPServer(
			{
				domain: 'b.localhost',
				port: 0,
				bindAddress: '127.0.0.1',
				requireTls: false,
				dialbackSecret: 'peer',
				logger: silentLogger,
				delegates: {
					// The rooms `vault` and `safe` stand for password-protected rooms, whose password is 1234
					authorizeMucJoin: async ({ roomId, password }) =>
						roomId === 'team' || password === '1234' ? { allow: true } : { allow: false, reason: 'not-authorized' },
				},
			},
			{ resolver },
		);
		await peer.start();
		ports.set('b.localhost', peer.getListeningPort() as number);
		peer.mucCreateRoom({ roomId: 'team', public: false });
		peer.mucCreateRoom({ roomId: 'vault', public: false });
		peer.mucCreateRoom({ roomId: 'safe', public: false });
	});

	afterAll(async () => {
		await peer.stop();
		await service.stopped();
	});

	beforeEach(() => {
		settled.length = 0;
		mockRoom.addUserToRoom.mockReset();
		mockRoom.create.mockReset();
		upsertXMPPUser.mockClear();
		findOneLocalByUsernameIgnoringCase.mockClear();
		findUserById.mockReset().mockResolvedValue(null);
		findRoomById.mockReset().mockResolvedValue(null);
		setJoinCodeById.mockClear();
		mockRoom.removeUserFromRoom.mockReset();
		jest.mocked(Message.saveSystemMessage).mockReset();
	});

	const inviteAndWait = async (inviteeJid: string) => {
		peer.mucInvite({ roomId: 'team', inviteeJid, inviterJid: inviter.username });
		await waitFor(() => settled.some(({ event }) => event === 'muc.inviteReceived'));
		expect(settled).toEqual([{ event: 'muc.inviteReceived', outcome: 'ok' }]);
	};

	it('adds the invitee to the room that mirrors the remote room (R1)', async () => {
		roomWithThatJid = {
			_id: 'mirror-id',
			xmppFederation: { version: 1, role: 'remote-muc', muc: roomJid, origin: 'conference.b.localhost' },
		};

		await inviteAndWait('alice@a.localhost');

		expect(mockRoom.addUserToRoom).toHaveBeenCalledWith('mirror-id', localUser, inviter, { skipSystemMessage: true });
	});

	it('adds the invitee whatever the case of the localpart (addressing R1)', async () => {
		roomWithThatJid = {
			_id: 'mirror-id',
			xmppFederation: { version: 1, role: 'remote-muc', muc: roomJid, origin: 'conference.b.localhost' },
		};

		await inviteAndWait('ALICE@a.localhost');

		expect(findOneLocalByUsernameIgnoringCase).toHaveBeenCalledWith('ALICE', expect.anything());
		expect(mockRoom.addUserToRoom).toHaveBeenCalledWith('mirror-id', localUser, inviter, { skipSystemMessage: true });
	});

	// A hosted room keeps the JID it was created with, so one created under a former domain is not on ours
	it('never adds the invitee to a room this server hosts, whatever its JID (R14)', async () => {
		roomWithThatJid = { _id: 'hosted-id', xmppFederation: { version: 1, role: 'host-muc', muc: roomJid, origin: 'a.localhost' } };

		await inviteAndWait('alice@a.localhost');

		expect(mockRoom.addUserToRoom).not.toHaveBeenCalled();
		expect(mockRoom.create).not.toHaveBeenCalled();
		expect(upsertXMPPUser).not.toHaveBeenCalled();
	});

	it('never takes a remote user for the invitee, whatever the localpart unescapes to (addressing R1)', async () => {
		roomWithThatJid = {
			_id: 'mirror-id',
			xmppFederation: { version: 1, role: 'remote-muc', muc: roomJid, origin: 'conference.b.localhost' },
		};

		await inviteAndWait(`${escapeLocalpart(remoteUser.username)}@a.localhost`);

		expect(findOneLocalByUsernameIgnoringCase).toHaveBeenCalledWith(remoteUser.username, expect.anything());
		expect(mockRoom.addUserToRoom).not.toHaveBeenCalled();
		expect(mockRoom.create).not.toHaveBeenCalled();
	});

	describe('password-protected rooms (fmn-spiral-6 remote-rooms R12)', () => {
		const lockedRoom = (roomId: string) => {
			const muc = `${roomId}@conference.b.localhost`;
			const mirror = { _id: `${roomId}-mirror`, xmppFederation: { version: 1, role: 'remote-muc', muc, origin: 'conference.b.localhost' } };
			roomWithThatJid = mirror as Partial<IRoom>;
			findUserById.mockResolvedValue(localUser);
			findRoomById.mockResolvedValue(mirror);
			return mirror;
		};
		const inviteHandled = async (roomId: string, password?: string) => {
			peer.mucInvite({ roomId, inviteeJid: 'alice@a.localhost', inviterJid: inviter.username, ...(password && { password }) });
			await waitFor(() => settled.some(({ event }) => event === 'muc.inviteReceived'));
			expect(settled.filter(({ event }) => event === 'muc.inviteReceived')).toEqual([{ event: 'muc.inviteReceived', outcome: 'ok' }]);
		};

		it('joins with the password the invitation carries, and keeps it for later joins', async () => {
			const mirror = lockedRoom('vault');

			await inviteHandled('vault', '1234');

			expect(mockRoom.addUserToRoom).toHaveBeenCalledWith(mirror._id, localUser, inviter, { skipSystemMessage: true });
			expect(setJoinCodeById).toHaveBeenCalledWith(mirror._id, '1234');
			expect(mockRoom.removeUserFromRoom).not.toHaveBeenCalled();
			expect(Message.saveSystemMessage).toHaveBeenCalledWith('au', mirror._id, localUser.username, localUser, {
				u: { _id: inviter._id, username: inviter.username },
			});
		});

		it('takes the invitee back out when the room refuses the join for want of its password', async () => {
			const mirror = lockedRoom('safe');

			await inviteHandled('safe');

			expect(mockRoom.addUserToRoom).toHaveBeenCalledWith(mirror._id, localUser, inviter, { skipSystemMessage: true });
			expect(mockRoom.removeUserFromRoom).toHaveBeenCalledWith(mirror._id, localUser, { skipSystemMessage: true });
			expect(setJoinCodeById).not.toHaveBeenCalled();
			// D36: a join the room refused leaves no "added" message behind
			expect(Message.saveSystemMessage).not.toHaveBeenCalled();
		});
	});
});
