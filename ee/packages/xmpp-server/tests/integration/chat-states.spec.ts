import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

import { api, Message, Room } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import type Element from 'ltx/lib/Element';

import { XMPP_SERVER_DEFAULTS } from '../../src/config';
import type { IncomingChatMessage, IncomingChatState, XMPPServerEventMap } from '../../src/events';
import type { Logger } from '../../src/logger';
import type { XmppDnsResolver } from '../../src/s2s/dnsResolver';
import type { UserActivity } from '../../src/service/helpers/typingIndicators';
import { XMPPServerService } from '../../src/service/XMPPServerService';
import { xml } from '../../src/xml/build';
import { localUserCapsVer } from '../../src/xml/caps';
import type { ChatState } from '../../src/xml/chatStates';
import { NS_CAPS, NS_CHATSTATES, NS_CONFERENCE, NS_CORRECT, NS_DISCO_INFO, NS_PING, NS_STANZA_ERRORS } from '../../src/xml/namespaces';
import { XMPPServer } from '../../src/XMPPServer';

const settings = new Map<string, unknown>();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent = jest.fn();
	},
	License: { hasModule: async () => true },
	Settings: { get: async (key: string) => settings.get(key) },
	api: { broadcast: jest.fn(async () => undefined) },
	Message: { saveMessageFromFederation: jest.fn(async () => undefined) },
	Room: { createDirectMessage: jest.fn() },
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

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '..', 'fixtures', name), 'utf8');

const freePort = (): Promise<number> =>
	new Promise((resolve, reject) => {
		const probe = net.createServer();
		probe.once('error', reject);
		probe.listen(0, '127.0.0.1', () => {
			const { port } = probe.address() as net.AddressInfo;
			probe.close(() => resolve(port));
		});
	});

const waitFor = <T>(check: () => T | undefined, timeoutMs = 15000): Promise<T> =>
	new Promise((resolve, reject) => {
		const started = Date.now();
		const timer = setInterval(() => {
			const value = check();
			if (value !== undefined) {
				clearInterval(timer);
				resolve(value);
			} else if (Date.now() - started > timeoutMs) {
				clearInterval(timer);
				reject(new Error('Timed out'));
			}
		}, 25);
	});

const sendRaw = (server: XMPPServer, stanza: Element): Promise<void> =>
	(server as unknown as { send: (stanza: Element) => Promise<void> }).send.call(server, stanza);

describe('Chat states over S2S', () => {
	const ports = new Map<string, number>();
	const resolver: XmppDnsResolver = async (domain) => [{ host: '127.0.0.1', port: ports.get(domain) as number }];

	const startServer = async (domain: string): Promise<XMPPServer> => {
		const server = new XMPPServer(
			{
				domain,
				port: 0,
				bindAddress: '127.0.0.1',
				tls: { cert: fixture(`${domain}.cert.pem`), key: fixture(`${domain}.key.pem`) },
				dialbackSecret: `secret-of-${domain}`,
				logger: silentLogger,
			},
			{ resolver },
		);
		await server.start();
		ports.set(domain, server.getListeningPort() as number);
		return server;
	};

	let serverA: XMPPServer;
	let serverB: XMPPServer;

	beforeAll(async () => {
		serverA = await startServer('a.localhost');
		serverB = await startServer('b.localhost');
	});

	afterAll(async () => {
		await serverA.stop();
		await serverB.stop();
	});

	it('puts active on a DM message and on its correction (R2)', async () => {
		const received: IncomingChatMessage[] = [];
		serverB.on('message.received', (message) => received.push(message));

		await serverA.sendChatMessage({ from: 'alice@a.localhost', to: 'bob@b.localhost', body: 'helo', id: 'cs1' });
		await serverA.sendChatMessage({ from: 'alice@a.localhost', to: 'bob@b.localhost', body: 'hello', id: 'cs2', replaceId: 'cs1' });

		const original = await waitFor(() => received.find((message) => message.id === 'cs1'));
		const correction = await waitFor(() => received.find((message) => message.id === 'cs2'));
		expect(original.chatState).toBe('active');
		expect(correction).toMatchObject({ replaceId: 'cs1', chatState: 'active' });
	});
});

describe('XMPPServerService: chat states', () => {
	const alice = { _id: 'alice-id', username: 'alice', status: 'online' };
	const olga = { _id: 'olga-id', username: 'olga', status: 'offline' };
	const carol = { _id: 'carol-id', username: 'carol@b.localhost', federated: true, xmppFederation: { version: 1 } };
	const users: Record<string, object> = { [alice._id]: alice, [olga._id]: olga, [carol._id]: carol };
	const remoteUsers: Record<string, object> = {
		'bob@b.localhost': { _id: 'bob-id', username: 'bob@b.localhost', name: 'Bob', federated: true, xmppFederation: { version: 1 } },
		'frank@b.localhost': { _id: 'frank-id', username: 'frank@b.localhost', name: 'Frank', federated: true, xmppFederation: { version: 1 } },
	};

	const rooms: Record<string, object> = {
		dm: {
			_id: 'dm',
			uids: [alice._id, 'bob-id'],
			xmppFederation: { version: 1, role: 'dm', with: 'bob@b.localhost', origin: 'b.localhost' },
		},
		dmWithFrank: {
			_id: 'dmWithFrank',
			uids: [alice._id, 'frank-id'],
			xmppFederation: { version: 1, role: 'dm', with: 'frank@b.localhost', origin: 'b.localhost' },
		},
		dmOfOlga: {
			_id: 'dmOfOlga',
			uids: [olga._id, 'bob-id'],
			xmppFederation: { version: 1, role: 'dm', with: 'bob@b.localhost', origin: 'b.localhost' },
		},
		hosted: { _id: 'hosted', xmppFederation: { version: 1, role: 'host-muc', muc: 'team@conference.a.localhost', origin: 'a.localhost' } },
		remote: {
			_id: 'remote',
			xmppFederation: { version: 1, role: 'remote-muc', muc: 'team@conference.b.localhost', origin: 'b.localhost' },
		},
		plain: { _id: 'plain' },
	};

	/** Alice's XMPP DMs by partner. */
	const directMessages: Record<string, object> = { 'bob@b.localhost': rooms.dm, 'frank@b.localhost': rooms.dmWithFrank };

	const findUserById = jest.fn(async (id: string) => users[id] ?? null);
	const findDirectMessage = jest.fn(async (uid: string, remoteJid: string) =>
		uid === alice._id ? (directMessages[remoteJid] ?? null) : null,
	);
	const upsertXMPPUser = jest.fn(async (jid: string) => ({ _id: `${jid}-id`, username: jid }));
	// Copies, as database reads are: a later change of a user's status does not reach a record already read
	const readUsersByIds = jest.fn((ids: string[]) => ({
		toArray: async () =>
			[...Object.values(users), ...Object.values(remoteUsers)]
				.filter((user) => ids.includes((user as { _id: string })._id))
				.map((user) => ({ ...user })),
	}));
	const readDirectMessagesOf = jest.fn((uid: string) => ({
		toArray: async () => (uid === alice._id ? Object.values(directMessages) : []),
	}));

	/** Holds the next call of `read` until `release` is called; what it returns is read when it is called. */
	const holdNext = <A extends unknown[]>(read: jest.Mock<{ toArray: () => Promise<object[]> }, A>) => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const readNow = read.getMockImplementation() as (...args: A) => { toArray: () => Promise<object[]> };
		read.mockImplementationOnce((...args: A) => {
			const rows = readNow(...args).toArray();
			return {
				toArray: async () => {
					const read = await rows;
					await held;
					return read;
				},
			};
		});
		const calls = read.mock.calls.length;
		return { release, reading: () => waitFor(() => (read.mock.calls.length > calls ? true : undefined)) };
	};
	// Hosted and remote rooms are left out so that no start restores them
	const readRoomsByXMPPRole = jest.fn((role: string) => ({
		toArray: async () =>
			role === 'dm'
				? Object.values(rooms).filter((room) => (room as { xmppFederation?: { role?: string } }).xmppFederation?.role === 'dm')
				: [],
	}));

	/** Holds the next read of the XMPP DMs, as a presence resend makes, until `release` is called. */
	const holdNextDmRead = () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const read = readRoomsByXMPPRole.getMockImplementation() as (role: string) => { toArray: () => Promise<object[]> };
		readRoomsByXMPPRole.mockImplementationOnce((role: string) => ({
			toArray: async () => {
				await held;
				return read(role).toArray();
			},
		}));
		const calls = readRoomsByXMPPRole.mock.calls.length;
		return { release, reading: () => waitFor(() => (readRoomsByXMPPRole.mock.calls.length > calls ? true : undefined)) };
	};

	const ports = new Map<string, number>();
	const resolver: XmppDnsResolver = async (domain) => [{ host: '127.0.0.1', port: ports.get(domain) as number }];
	const settled: { event: string; outcome: string }[] = [];
	const inbound: Element[] = [];

	let service: XMPPServerService;
	let peer: XMPPServer;

	const handlerOf = (event: string) => {
		const { onEvent } = service as unknown as { onEvent: jest.Mock };
		const [, handler] = onEvent.mock.calls.find(([name]) => name === event);
		return handler;
	};

	const coreOf = (): XMPPServer => (service as unknown as { server: XMPPServer }).server;

	/** Hands the service an event as its protocol core would emit it. */
	const emitFromCore = <K extends keyof XMPPServerEventMap>(type: K, event: XMPPServerEventMap[K]): void => {
		(coreOf() as unknown as { emitter: { emit: (type: K, event: XMPPServerEventMap[K]) => void } }).emitter.emit(type, event);
	};

	/** Every typing indicator change the service has broadcast. */
	const typingShown = (): UserActivity[] =>
		jest
			.mocked(api.broadcast)
			.mock.calls.filter(([event]) => event === 'user.activity')
			.map(([, activity]) => activity as UserActivity);

	const waitForTyping = (activity: UserActivity, since: number): Promise<UserActivity> =>
		waitFor(() =>
			typingShown()
				.slice(since)
				.find((shown) => shown.roomId === activity.roomId && shown.user === activity.user && shown.isTyping === activity.isTyping),
		);

	/** Resolves once the service has handled one more `event` than it had by `since`. */
	const handled = (event: string, since: number) => waitFor(() => settled.slice(since).find((entry) => entry.event === event));

	const sendChatState = (from: string, to: string, chatState: ChatState, body?: string): Promise<void> =>
		sendRaw(
			peer,
			xml(
				'message',
				{ from, to, type: 'chat' },
				body === undefined ? undefined : xml('body', {}, body),
				xml(chatState, { xmlns: NS_CHATSTATES }),
			),
		);

	const sendPresence = (from: string, to: string, type: 'unavailable' | 'error'): Promise<void> =>
		sendRaw(
			peer,
			xml(
				'presence',
				{ from, to, type },
				type === 'error' ? xml('error', { type: 'cancel' }, xml('remote-server-not-found', { xmlns: NS_STANZA_ERRORS })) : undefined,
			),
		);

	const bobTyping: UserActivity = { roomId: 'dm', user: 'bob@b.localhost', isTyping: true };
	const bobStopped: UserActivity = { ...bobTyping, isTyping: false };

	/** Has bob type to alice until the service shows it, sending again while the service is unreachable. */
	const showBobTyping = async (): Promise<void> => {
		for (let attempt = 0; attempt < 5; attempt++) {
			const since = typingShown().length;
			await sendChatState('bob@b.localhost/pc', 'alice@a.localhost', 'composing');
			if (await waitForTyping(bobTyping, since).catch(() => undefined)) {
				return;
			}
		}
		throw new Error('bob is never shown typing');
	};

	/** Hands a typing report to the service as the broker does, and resolves once it is handled. */
	const reportActivity = async (rid: string, uid: string, activities: string[]): Promise<void> => {
		const before = settled.length;
		await handlerOf('room.user-activity')({ rid, uid, activities });
		await waitFor(() => (settled.slice(before).some(({ event }) => event === 'room.user-activity') ? true : undefined));
	};

	const changeSettings = async (changes: Record<string, unknown>): Promise<void> => {
		for (const [key, value] of Object.entries(changes)) {
			settings.set(key, value);
		}
		await handlerOf('watch.settings')({ setting: { _id: Object.keys(changes)[0] } });
	};

	let nextIqId = 0;

	/** Sends disco#info from the peer and resolves with the service's answer, asking again while the service is unreachable. */
	const discoInfo = async (from: string, to: string, node?: string): Promise<Element> => {
		for (let attempt = 0; attempt < 5; attempt++) {
			const id = `disco-${++nextIqId}`;
			await sendRaw(peer, xml('iq', { from, to, type: 'get', id }, xml('query', { xmlns: NS_DISCO_INFO, node })));
			const answer = await waitFor(() => inbound.find((stanza) => stanza.name === 'iq' && stanza.attrs.id === id), 3000).catch(
				() => undefined,
			);
			if (answer) {
				return answer;
			}
		}
		throw new Error(`No answer to disco#info on ${to}`);
	};

	const featuresOf = (answer: Element): string[] =>
		answer
			.getChild('query', NS_DISCO_INFO)
			?.getChildren('feature')
			.map((feature) => feature.attrs.var as string) ?? [];

	const errorConditionOf = (answer: Element): string | undefined =>
		answer
			.getChild('error')
			?.children.find((child): child is Element => typeof child !== 'string' && child.attrs.xmlns === NS_STANZA_ERRORS)?.name;

	const sendProbe = (from: string, to: string, id?: string): Promise<void> =>
		sendRaw(peer, xml('presence', { from, to, type: 'probe', id }));

	/** Every presence the peer has received since `since`, from and to the JIDs given. */
	const presenceReceived = (since: number, { from, to }: { from?: string; to?: string }): Element[] =>
		inbound
			.slice(since)
			.filter((stanza) => stanza.name === 'presence' && (!from || stanza.attrs.from === from) && (!to || stanza.attrs.to === to));

	type SentPresence = { from: string; to: string; type?: string; id?: string; ver?: string };

	const describePresence = (presence: Element): SentPresence => ({
		from: presence.attrs.from,
		to: presence.attrs.to,
		type: presence.attrs.type,
		id: presence.attrs.id,
		ver: presence.getChild('c', NS_CAPS)?.attrs.ver,
	});

	/** The presence alice, online, and olga, offline, send their DM partners, in the order `presenceResent` sorts them. */
	const aliceAvailable: SentPresence[] = [
		{ from: 'alice@a.localhost', to: 'bob@b.localhost' },
		{ from: 'alice@a.localhost', to: 'frank@b.localhost' },
	];
	const everyLocalUser: SentPresence[] = [...aliceAvailable, { from: 'olga@a.localhost', to: 'bob@b.localhost', type: 'unavailable' }];

	const withCaps = (presences: SentPresence[], ver: string): SentPresence[] => presences.map((presence) => ({ ...presence, ver }));

	/** Waits until the peer has received `count` presences from local users since `since`, and returns all it received by then, sorted by sender and addressee. */
	const presenceResent = async (since: number, count: number): Promise<SentPresence[]> => {
		const fromLocalUsers = () => presenceReceived(since, {}).filter((presence) => presence.attrs.from?.endsWith('@a.localhost'));
		await waitFor(() => (fromLocalUsers().length >= count ? true : undefined));
		// Anything else the service sent with them reaches the peer before this answer
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');
		return fromLocalUsers()
			.map(describePresence)
			.sort((a, b) => `${a.from} ${a.to}`.localeCompare(`${b.from} ${b.to}`));
	};

	/** Moves the service's listener to a new port, which restarts it with whatever else `changes` sets. */
	const restartWith = async (changes: Record<string, unknown>): Promise<void> => {
		const core = coreOf();
		const port = await freePort();
		ports.set('a.localhost', port);
		await changeSettings({ ...changes, XMPP_Server_Port: port });
		expect(coreOf()).not.toBe(core);
	};

	beforeAll(async () => {
		mockModel('Users', {
			findOneById: (id: string) => findUserById(id),
			findByIds: (ids: string[]) => readUsersByIds(ids),
			// A copy, as a database read is: a later change of alice's status does not reach a record already read
			findOneLocalByUsernameIgnoringCase: async (username: string) => (username.toLowerCase() === alice.username ? { ...alice } : null),
			findOneByUsername: async (username: string) => remoteUsers[username] ?? null,
			updateStatusAndStatusDefaultById: async () => undefined,
			upsertXMPPUser: (jid: string) => upsertXMPPUser(jid),
		});
		mockModel('Rooms', {
			findByXMPPRole: (role: string) => readRoomsByXMPPRole(role),
			findOneById: async (id: string) => rooms[id] ?? null,
			findOneByXMPPMucJid: async (muc: string) =>
				Object.values(rooms).find((room) => (room as { xmppFederation?: { muc?: string } }).xmppFederation?.muc === muc) ?? null,
			findOneXMPPDirectMessageByUserIdAndRemoteJid: (uid: string, remoteJid: string) => findDirectMessage(uid, remoteJid),
			findXMPPDirectMessagesByUserId: (uid: string) => readDirectMessagesOf(uid),
		});
		mockModel('Messages', {
			findOneByFederationId: async () => null,
			findOneById: async () => null,
		});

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
			{ domain: 'b.localhost', port: 0, bindAddress: '127.0.0.1', requireTls: false, dialbackSecret: 'peer', logger: silentLogger },
			{ resolver },
		);
		const routed = peer as unknown as { handleInboundStanza: (stanza: Element) => void };
		const route = routed.handleInboundStanza.bind(peer);
		routed.handleInboundStanza = (stanza) => {
			inbound.push(stanza);
			route(stanza);
		};
		await peer.start();
		ports.set('b.localhost', peer.getListeningPort() as number);
	});

	afterAll(async () => {
		await peer.stop();
		await service.stopped();
		jest.restoreAllMocks();
	});

	beforeEach(() => {
		settings.delete('UI_Use_Real_Name');
		alice.status = 'online';
		findUserById.mockClear();
		findDirectMessage.mockClear();
		upsertXMPPUser.mockClear();
		jest.mocked(Room.createDirectMessage).mockReset();
		jest.mocked(Message.saveMessageFromFederation).mockClear();
	});

	it("answers disco#info on a local user's bare JID to the partner of their XMPP DM (R6, service-discovery R8)", async () => {
		const answer = await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		expect(answer.attrs.type).toBe('result');
		expect(answer.getChild('query', NS_DISCO_INFO)?.getChild('identity')?.attrs).toMatchObject({ category: 'account', type: 'registered' });
		expect(featuresOf(answer)).toContain(NS_CHATSTATES);
		expect(findDirectMessage).toHaveBeenCalledWith(alice._id, 'bob@b.localhost');
	});

	it.each([
		[NS_PING, 'ping R3'],
		[NS_CORRECT, 'message-corrections R8'],
		[NS_CONFERENCE, 'remote-muc R15'],
	])("advertises %s on a local user's JID to their DM partner (%s)", async (feature) => {
		const answer = await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		expect(featuresOf(answer)).toContain(feature);
	});

	it("answers service-unavailable to disco#info from a DM partner's server domain (R6)", async () => {
		const answer = await discoInfo('b.localhost', 'alice@a.localhost');

		expect(answer.attrs.type).toBe('error');
		expect(errorConditionOf(answer)).toBe('service-unavailable');
		expect(findDirectMessage).not.toHaveBeenCalled();
	});

	it('answers service-unavailable to disco#info from a JID that is not a DM partner, or on a username that does not exist (R6, service-discovery R8)', async () => {
		const stranger = await discoInfo('eve@b.localhost/pc', 'alice@a.localhost');
		const nobody = await discoInfo('bob@b.localhost/pc', 'ghost@a.localhost');

		expect(errorConditionOf(stranger)).toBe('service-unavailable');
		expect(errorConditionOf(nobody)).toBe('service-unavailable');
	});

	it("sends composing for a local user's typing in an XMPP DM, and paused once they stop (R1, R16)", async () => {
		const states: IncomingChatState[] = [];
		peer.on('message.chatState', (state) => states.push(state));

		await reportActivity('dm', alice._id, ['user-typing']);
		await waitFor(() => states.find(({ chatState }) => chatState === 'composing'));
		await reportActivity('dm', alice._id, []);
		await waitFor(() => states.find(({ chatState }) => chatState === 'paused'));

		expect(states).toEqual([
			expect.objectContaining({ from: 'alice@a.localhost', to: 'bob@b.localhost', chatState: 'composing' }),
			expect.objectContaining({ from: 'alice@a.localhost', to: 'bob@b.localhost', chatState: 'paused' }),
		]);
	});

	it("reports a local member's typing in a hosted room under their username, and in a remote room from their JID without joining it (R7)", async () => {
		const report = jest.spyOn(XMPPServer.prototype, 'reportActivity');
		const join = jest.spyOn(XMPPServer.prototype, 'mucJoinRemoteRoom');

		await reportActivity('hosted', alice._id, ['user-typing']);
		await reportActivity('remote', alice._id, []);

		expect(report.mock.calls).toEqual([
			[{ kind: 'host-muc', roomId: 'team', nick: 'alice', typing: true }],
			[{ kind: 'remote-muc', localJid: 'alice@a.localhost', roomJid: 'team@conference.b.localhost', typing: false }],
		]);
		expect(join).not.toHaveBeenCalled();
		report.mockRestore();
		join.mockRestore();
	});

	it('drops a typing report that a later one overtakes while the user is read, so a stop is never undone (R1, R16)', async () => {
		const report = jest.spyOn(XMPPServer.prototype, 'reportActivity');
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		findUserById.mockImplementationOnce(async (id: string) => {
			await held;
			return users[id] ?? null;
		});

		const before = settled.length;
		await handlerOf('room.user-activity')({ rid: 'dm', uid: alice._id, activities: ['user-typing'] });
		await waitFor(() => (findUserById.mock.calls.length === 1 ? true : undefined));
		await reportActivity('dm', alice._id, []);
		release();
		await waitFor(() => (settled.slice(before).filter(({ event }) => event === 'room.user-activity').length === 2 ? true : undefined));

		expect(report.mock.calls).toEqual([[{ kind: 'dm', userJid: 'alice@a.localhost', partnerJid: 'bob@b.localhost', typing: false }]]);
		report.mockRestore();
	});

	it('sends nothing for typing outside an XMPP room, without reading the user, nor for a remote user (R1, R7)', async () => {
		const report = jest.spyOn(XMPPServer.prototype, 'reportActivity');

		await reportActivity('plain', alice._id, ['user-typing']);
		expect(findUserById).not.toHaveBeenCalled();
		await reportActivity('dm', carol._id, ['user-typing']);

		expect(report).not.toHaveBeenCalled();
		report.mockRestore();
	});

	it('sends nothing for typing in an XMPP DM from a user who is not one of its members, without reading the user (R1)', async () => {
		const report = jest.spyOn(XMPPServer.prototype, 'reportActivity');

		await reportActivity('dm', 'eve-id', ['user-typing']);

		expect(findUserById).not.toHaveBeenCalled();
		expect(report).not.toHaveBeenCalled();
		report.mockRestore();
	});

	it("counts a local user's activity with the handlers in /stats and /metrics (configuration-and-lifecycle R13)", async () => {
		const before = settled.length;

		await reportActivity('plain', alice._id, ['user-typing']);

		expect(settled.slice(before)).toEqual([{ event: 'room.user-activity', outcome: 'ok' }]);
	});

	it("clears a partner's typing on unavailable or error presence from their bare JID, not from a resource (R3)", async () => {
		let since = typingShown().length;
		await showBobTyping();

		await sendPresence('bob@b.localhost/pc', 'alice@a.localhost', 'unavailable');
		await sendPresence('bob@b.localhost/pc', 'alice@a.localhost', 'error');
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');
		expect(typingShown().slice(since)).not.toContainEqual(bobStopped);

		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		await sendPresence('bob@b.localhost', 'alice@a.localhost', 'unavailable');
		// Answered only once the service has handled everything the peer sent before it
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');
		await changeSettings({ XMPP_Server_Presence_Enabled: true });
		expect(typingShown().slice(since)).not.toContainEqual(bobStopped);

		await sendPresence('bob@b.localhost', 'alice@a.localhost', 'unavailable');
		await waitForTyping(bobStopped, since);

		since = typingShown().length;
		await showBobTyping();
		await sendPresence('bob@b.localhost', 'alice@a.localhost', 'error');
		await waitForTyping(bobStopped, since);
	});

	it('ignores a chat state from a JID with no DM with the user, creating no room and answering nothing (R5)', async () => {
		const since = typingShown().length;
		const handledSince = settled.length;
		const inboundSince = inbound.length;

		await sendChatState('eve@b.localhost/pc', 'alice@a.localhost', 'composing');
		await handled('message.chatState', handledSince);
		// Any error answer would reach the peer before this one
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		expect(findDirectMessage).toHaveBeenCalledWith(alice._id, 'eve@b.localhost');
		expect(typingShown().slice(since)).toEqual([]);
		expect(Room.createDirectMessage).not.toHaveBeenCalled();
		expect(inbound.slice(inboundSince).filter((stanza) => stanza.name !== 'iq')).toEqual([]);
	});

	it('ignores a chat state to a username that does not exist (R5)', async () => {
		const since = typingShown().length;
		const handledSince = settled.length;
		const inboundSince = inbound.length;

		await sendChatState('bob@b.localhost/pc', 'ghost@a.localhost', 'composing');
		await handled('message.chatState', handledSince);
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		expect(typingShown().slice(since)).toEqual([]);
		expect(Room.createDirectMessage).not.toHaveBeenCalled();
		expect(inbound.slice(inboundSince).filter((stanza) => stanza.name !== 'iq')).toEqual([]);
	});

	it('stores a message with a body and a chat state from a non-partner, and shows no indicator (R5)', async () => {
		// From then on every lookup finds the DM the message creates
		jest.mocked(Room.createDirectMessage).mockImplementation(async () => {
			directMessages['mallory@b.localhost'] = { _id: 'dmWithMallory' };
			return { rid: 'dmWithMallory' };
		});
		const since = typingShown().length;
		const handledSince = settled.length;

		await sendChatState('mallory@b.localhost/pc', 'alice@a.localhost', 'composing', 'hello');
		await handled('message.received', handledSince);
		delete directMessages['mallory@b.localhost'];

		expect(Message.saveMessageFromFederation).toHaveBeenCalledWith(expect.objectContaining({ rid: 'dmWithMallory', msg: 'hello' }));
		expect(typingShown().slice(since)).toEqual([]);
	});

	it('shows a hosted room occupant typing under the name the workspace shows, leaves it on gone and clears it when they leave, kicked or not (R9)', async () => {
		settings.set('UI_Use_Real_Name', true);
		const since = typingShown().length;
		const handledSince = settled.length;
		const occupant = { roomId: 'team', fromNick: 'bobby', fromJid: 'bob@b.localhost/pc', raw: xml('message') };
		const typing: UserActivity = { roomId: 'hosted', user: 'Bob', isTyping: true };

		emitFromCore('muc.chatStateReceived', { ...occupant, chatState: 'composing' });
		await waitForTyping(typing, since);
		emitFromCore('muc.chatStateReceived', { ...occupant, chatState: 'gone' });
		await waitFor(() => settled.slice(handledSince).filter(({ event }) => event === 'muc.chatStateReceived').length === 2 || undefined);
		expect(typingShown().slice(since)).not.toContainEqual({ ...typing, isTyping: false });

		emitFromCore('muc.occupantLeft', { roomId: 'team', nick: 'bobby', jid: 'bob@b.localhost/pc', reason: 'kicked' });
		expect(typingShown().at(-1)).toEqual({ ...typing, isTyping: false });
	});

	it('shows a remote occupant with no record as remote-muc R6 would, creating none, and a copy of the state shown changes nothing (R10)', async () => {
		const since = typingShown().length;
		const handledSince = settled.length;
		const ally = { roomJid: 'team@conference.b.localhost', fromNick: 'Ally', raw: xml('message') };
		const typing: UserActivity = { roomId: 'remote', user: 'Ally#team@conference.b.localhost', isTyping: true };

		emitFromCore('muc.remoteChatState', { ...ally, chatState: 'composing' });
		emitFromCore('muc.remoteChatState', { ...ally, chatState: 'composing' });
		await waitFor(() => settled.slice(handledSince).filter(({ event }) => event === 'muc.remoteChatState').length === 2 || undefined);
		emitFromCore('muc.remoteOccupantLeft', { roomJid: ally.roomJid, nick: 'Ally' });

		expect(typingShown().slice(since)).toEqual([typing, { ...typing, isTyping: false }]);
		expect(upsertXMPPUser).not.toHaveBeenCalled();
	});

	it('sends the current presence between subscribed and subscribe (presence R7)', async () => {
		const since = inbound.length;

		await sendRaw(peer, xml('presence', { from: 'bob@b.localhost', to: 'alice@a.localhost', type: 'subscribe' }));
		await waitFor(() => presenceReceived(since, { to: 'bob@b.localhost' }).find((presence) => presence.attrs.type === 'subscribe'));

		expect(presenceReceived(since, { to: 'bob@b.localhost' }).map(describePresence)).toEqual([
			{ from: 'alice@a.localhost', to: 'bob@b.localhost', type: 'subscribed' },
			{ from: 'alice@a.localhost', to: 'bob@b.localhost', ver: localUserCapsVer(true) },
			{ from: 'alice@a.localhost', to: 'bob@b.localhost', type: 'subscribe' },
		]);
	});

	it("answers a partner's probe with the current presence carrying caps (presence R8)", async () => {
		const answerTo = async (id: string): Promise<Element> => {
			const before = inbound.length;
			await sendProbe('bob@b.localhost', 'alice@a.localhost', id);
			return waitFor(() => presenceReceived(before, { to: 'bob@b.localhost' })[0]);
		};

		expect(describePresence(await answerTo('probe-online'))).toEqual({
			from: 'alice@a.localhost',
			to: 'bob@b.localhost',
			ver: localUserCapsVer(true),
		});

		alice.status = 'away';
		const away = await answerTo('probe-away');
		expect(away.getChildText('show')).toBe('away');
		expect(away.attrs.id).toBeUndefined();

		alice.status = 'offline';
		expect(describePresence(await answerTo('probe-offline'))).toEqual({
			from: 'alice@a.localhost',
			to: 'bob@b.localhost',
			type: 'unavailable',
			id: 'probe-offline',
			ver: localUserCapsVer(true),
		});
	});

	it("answers a probe to a full JID with unavailable carrying the probe's id (presence R8)", async () => {
		const since = inbound.length;

		await sendProbe('bob@b.localhost', 'alice@a.localhost/rocketchat', 'probe-full');
		const answer = await waitFor(() => presenceReceived(since, { to: 'bob@b.localhost' })[0]);

		expect(describePresence(answer)).toEqual({
			from: 'alice@a.localhost',
			to: 'bob@b.localhost',
			type: 'unavailable',
			id: 'probe-full',
			ver: localUserCapsVer(true),
		});
	});

	it("answers a probe from anyone else with unsubscribed only, carrying the probe's id (presence R8)", async () => {
		const since = inbound.length;

		await sendProbe('eve@b.localhost/pc', 'alice@a.localhost', 'probe-stranger');
		await sendProbe('b.localhost', 'alice@a.localhost', 'probe-domain');
		await sendProbe('bob@b.localhost', 'ghost@a.localhost/pc', 'probe-nobody');
		await waitFor(() => (presenceReceived(since, {}).length >= 3 ? true : undefined));
		// Anything else the service sent with them reaches the peer before this answer
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		// presence R6: the one presence a JID that shares no DM with the user receives
		const answers = presenceReceived(since, {}).map(describePresence);
		expect(answers).toHaveLength(3);
		expect(answers).toEqual(
			expect.arrayContaining([
				{ from: 'alice@a.localhost', to: 'eve@b.localhost/pc', type: 'unsubscribed', id: 'probe-stranger' },
				{ from: 'alice@a.localhost', to: 'b.localhost', type: 'unsubscribed', id: 'probe-domain' },
				{ from: 'ghost@a.localhost', to: 'bob@b.localhost', type: 'unsubscribed', id: 'probe-nobody' },
			]),
		);
	});

	it('answers a probe that has no id with no id (presence R8)', async () => {
		alice.status = 'offline';
		const since = inbound.length;

		await sendProbe('eve@b.localhost', 'alice@a.localhost');
		await sendProbe('bob@b.localhost', 'alice@a.localhost/rocketchat');
		await sendProbe('bob@b.localhost', 'alice@a.localhost');
		await waitFor(() => (presenceReceived(since, {}).length >= 3 ? true : undefined));

		const answers = presenceReceived(since, {}).map(describePresence);
		const toBob = { from: 'alice@a.localhost', to: 'bob@b.localhost', type: 'unavailable', ver: localUserCapsVer(true) };
		expect(answers).toHaveLength(3);
		expect(answers.filter((answer) => answer.to === 'eve@b.localhost')).toEqual([
			{ from: 'alice@a.localhost', to: 'eve@b.localhost', type: 'unsubscribed' },
		]);
		expect(answers.filter((answer) => answer.to === 'bob@b.localhost')).toEqual([toBob, toBob]);
	});

	it('answers no probe while presence is off (presence R8)', async () => {
		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		try {
			const since = inbound.length;
			const handledSince = settled.length;

			await sendProbe('bob@b.localhost', 'alice@a.localhost', 'probe-partner');
			await sendProbe('eve@b.localhost', 'alice@a.localhost', 'probe-stranger');
			await waitFor(() => (settled.slice(handledSince).filter(({ event }) => event === 'presence.probe').length === 2 ? true : undefined));
			await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

			expect(presenceReceived(since, {})).toEqual([]);
		} finally {
			const since = inbound.length;
			await changeSettings({ XMPP_Server_Presence_Enabled: true });
			expect(await presenceResent(since, everyLocalUser.length)).toEqual(withCaps(everyLocalUser, localUserCapsVer(true)));
		}
	});

	it("sends every available user's presence with the new ver when chat states are turned off or on, with or without a restart (R13)", async () => {
		let since = inbound.length;
		await changeSettings({ XMPP_Server_Chat_States_Enabled: false });
		expect(await presenceResent(since, aliceAvailable.length)).toEqual(withCaps(aliceAvailable, localUserCapsVer(false)));

		since = inbound.length;
		await changeSettings({ XMPP_Server_Chat_States_Enabled: true });
		expect(await presenceResent(since, aliceAvailable.length)).toEqual(withCaps(aliceAvailable, localUserCapsVer(true)));

		since = inbound.length;
		await restartWith({ XMPP_Server_Chat_States_Enabled: false });
		expect(await presenceResent(since, aliceAvailable.length)).toEqual(withCaps(aliceAvailable, localUserCapsVer(false)));

		since = inbound.length;
		await restartWith({ XMPP_Server_Chat_States_Enabled: true });
		expect(await presenceResent(since, aliceAvailable.length)).toEqual(withCaps(aliceAvailable, localUserCapsVer(true)));

		// Nothing goes out while presence is off; turning it back on sends what presence R9 says
		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		since = inbound.length;
		await changeSettings({ XMPP_Server_Chat_States_Enabled: false });
		await changeSettings({ XMPP_Server_Chat_States_Enabled: true });
		expect(await presenceResent(since, 0)).toEqual([]);
		await changeSettings({ XMPP_Server_Presence_Enabled: true });
		expect(await presenceResent(since, everyLocalUser.length)).toEqual(withCaps(everyLocalUser, localUserCapsVer(true)));
	});

	it("sends every user's presence, unavailable included, when presence is turned back on (presence R9)", async () => {
		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		let since = inbound.length;
		await changeSettings({ XMPP_Server_Presence_Enabled: true });
		expect(await presenceResent(since, everyLocalUser.length)).toEqual(withCaps(everyLocalUser, localUserCapsVer(true)));

		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		since = inbound.length;
		await restartWith({ XMPP_Server_Presence_Enabled: true });
		expect(await presenceResent(since, everyLocalUser.length)).toEqual(withCaps(everyLocalUser, localUserCapsVer(true)));

		// Neither a restart that leaves it on nor turning XMPP off and on is turning it back on
		since = inbound.length;
		await restartWith({});
		await changeSettings({ XMPP_Server_Enabled: false });
		await changeSettings({ XMPP_Server_Enabled: true });
		expect(await presenceResent(since, 0)).toEqual([]);
	});

	it('counts a change made while XMPP is off only by the value presence has when XMPP comes back (presence R9)', async () => {
		// On when XMPP last ran and on when it comes back: nothing is owed, whatever happened in between
		await changeSettings({ XMPP_Server_Enabled: false });
		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		await changeSettings({ XMPP_Server_Presence_Enabled: true });
		let since = inbound.length;
		await changeSettings({ XMPP_Server_Enabled: true });
		expect(await presenceResent(since, 0)).toEqual([]);

		// Off when XMPP last ran and on when it comes back: presence is turned back on
		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		await changeSettings({ XMPP_Server_Enabled: false });
		await changeSettings({ XMPP_Server_Presence_Enabled: true });
		since = inbound.length;
		await changeSettings({ XMPP_Server_Enabled: true });
		expect(await presenceResent(since, everyLocalUser.length)).toEqual(withCaps(everyLocalUser, localUserCapsVer(true)));
	});

	it('sends no presence when presence is turned off while a resend reads the DMs (presence R5)', async () => {
		const { release, reading } = holdNextDmRead();
		const since = inbound.length;
		try {
			await changeSettings({ XMPP_Server_Chat_States_Enabled: false });
			await reading();
			await changeSettings({ XMPP_Server_Presence_Enabled: false });
			release();

			expect(await presenceResent(since, 0)).toEqual([]);
		} finally {
			release();
			await changeSettings({ XMPP_Server_Chat_States_Enabled: true });
			const restored = inbound.length;
			await changeSettings({ XMPP_Server_Presence_Enabled: true });
			expect(await presenceResent(restored, everyLocalUser.length)).toEqual(withCaps(everyLocalUser, localUserCapsVer(true)));
		}
	});

	it('sends the presence still owed from the new listener when the listener restarts while a resend reads the DMs (presence R9)', async () => {
		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		const { release, reading } = holdNextDmRead();
		const since = inbound.length;
		try {
			await changeSettings({ XMPP_Server_Presence_Enabled: true });
			await reading();
			await restartWith({});
		} finally {
			release();
		}

		expect(await presenceResent(since, everyLocalUser.length)).toEqual(withCaps(everyLocalUser, localUserCapsVer(true)));
	});

	it('sends the presence still owed on the next reconfiguration when a resend fails to read the DMs (R13, presence R9)', async () => {
		const { error } = (service as unknown as { logger: { error: jest.Mock } }).logger;
		const failures = error.mock.calls.length;
		readRoomsByXMPPRole.mockImplementationOnce(() => ({
			toArray: async () => {
				throw new Error('The database is unreachable');
			},
		}));
		const since = inbound.length;
		try {
			await changeSettings({ XMPP_Server_Chat_States_Enabled: false });
			await waitFor(() => (error.mock.calls.length > failures ? true : undefined));
			// The same value again: a reconfiguration that changes nothing
			await changeSettings({ XMPP_Server_Chat_States_Enabled: false });

			expect(await presenceResent(since, aliceAvailable.length)).toEqual(withCaps(aliceAvailable, localUserCapsVer(false)));
		} finally {
			const restored = inbound.length;
			await changeSettings({ XMPP_Server_Chat_States_Enabled: true });
			expect(await presenceResent(restored, aliceAvailable.length)).toEqual(withCaps(aliceAvailable, localUserCapsVer(true)));
		}
	});

	// Known defect: ../../docs/specs/presence.md#d4-a-presence-resend-drops-the-partners-beyond-the-outbound-queue
	it.skip('sends the new caps to every DM partner on a peer domain that is still connecting, past the outbound queue (presence D4)', async () => {
		// One partner more than the outbound queue holds, all on a domain the service has no connection to yet
		const partners = Array.from({ length: XMPP_SERVER_DEFAULTS.outboundQueueLimit + 1 }, (_, i) => `partner${i}@c.localhost`);
		const partnerRooms = partners.map((jid, i) => ({
			_id: `dmOnC${i}`,
			uids: [alice._id, `partner${i}-id`],
			xmppFederation: { version: 1, role: 'dm', with: jid, origin: 'c.localhost' },
		}));
		const read = readRoomsByXMPPRole.getMockImplementation() as (role: string) => { toArray: () => Promise<object[]> };
		readRoomsByXMPPRole.mockImplementationOnce((role: string) => ({
			toArray: async () => [...(await read(role).toArray()), ...(role === 'dm' ? partnerRooms : [])],
		}));

		const received: Element[] = [];
		const third = new XMPPServer(
			{ domain: 'c.localhost', port: 0, bindAddress: '127.0.0.1', requireTls: false, dialbackSecret: 'third', logger: silentLogger },
			{ resolver },
		);
		const routed = third as unknown as { handleInboundStanza: (stanza: Element) => void };
		const handle = routed.handleInboundStanza.bind(third);
		routed.handleInboundStanza = (stanza) => {
			received.push(stanza);
			handle(stanza);
		};
		await third.start();
		ports.set('c.localhost', third.getListeningPort() as number);
		const presences = () => received.filter((stanza) => stanza.name === 'presence');
		try {
			await changeSettings({ XMPP_Server_Chat_States_Enabled: false });
			await waitFor(() => (presences().length >= XMPP_SERVER_DEFAULTS.outboundQueueLimit ? true : undefined));
			// Anything else the resend sent to the domain reaches it before this answer
			await sendRaw(
				third,
				xml(
					'iq',
					{ from: 'partner0@c.localhost/pc', to: 'alice@a.localhost', type: 'get', id: 'after-resend' },
					xml('query', { xmlns: NS_DISCO_INFO }),
				),
			);
			await waitFor(() => received.find((stanza) => stanza.name === 'iq' && stanza.attrs.id === 'after-resend'));

			expect(
				presences()
					.map((presence) => ({ to: presence.attrs.to as string, ver: presence.getChild('c', NS_CAPS)?.attrs.ver }))
					.sort((a, b) => (a.to < b.to ? -1 : 1)),
			).toEqual([...partners].sort().map((to) => ({ to, ver: localUserCapsVer(false) })));
		} finally {
			await third.stop();
			const restored = inbound.length;
			await changeSettings({ XMPP_Server_Chat_States_Enabled: true });
			expect(await presenceResent(restored, aliceAvailable.length)).toEqual(withCaps(aliceAvailable, localUserCapsVer(true)));
		}
	});

	it('answers a probe with the status a change made while the probe was read (presence R8)', async () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const find = findDirectMessage.getMockImplementation() as (uid: string, remoteJid: string) => Promise<object | null>;
		findDirectMessage.mockImplementationOnce(async (uid: string, remoteJid: string) => {
			await held;
			return find(uid, remoteJid);
		});
		alice.status = 'offline';
		const since = inbound.length;
		const before = settled.length;
		try {
			await sendProbe('bob@b.localhost', 'alice@a.localhost', 'probe-overtaken');
			await waitFor(() => (findDirectMessage.mock.calls.length > 0 ? true : undefined));
			alice.status = 'online';
			await handlerOf('presence.status')({ user: { _id: alice._id, username: alice.username, status: alice.status } });
		} finally {
			release();
		}
		await handled('presence.probe', before);
		// Anything else the answer sent reaches the peer before this one
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		const seenByBob = presenceReceived(since, { from: 'alice@a.localhost', to: 'bob@b.localhost' }).map(describePresence);
		// The broadcast of the change, then the answer to the probe, both with the status alice has now
		const available = { from: 'alice@a.localhost', to: 'bob@b.localhost', ver: localUserCapsVer(true) };
		expect(seenByBob).toEqual([available, available]);
	});

	it('sends after subscribed the status a change made while the request was read (presence R7)', async () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const find = findDirectMessage.getMockImplementation() as (uid: string, remoteJid: string) => Promise<object | null>;
		findDirectMessage.mockImplementationOnce(async (uid: string, remoteJid: string) => {
			await held;
			return find(uid, remoteJid);
		});
		alice.status = 'offline';
		const since = inbound.length;
		try {
			await sendRaw(peer, xml('presence', { from: 'bob@b.localhost', to: 'alice@a.localhost', type: 'subscribe' }));
			await waitFor(() => (findDirectMessage.mock.calls.length > 0 ? true : undefined));
			alice.status = 'online';
			await handlerOf('presence.status')({ user: { _id: alice._id, username: alice.username, status: alice.status } });
		} finally {
			release();
		}
		await waitFor(() => presenceReceived(since, { to: 'bob@b.localhost' }).find((presence) => presence.attrs.type === 'subscribe'));

		const available = { from: 'alice@a.localhost', to: 'bob@b.localhost', ver: localUserCapsVer(true) };
		expect(presenceReceived(since, { from: 'alice@a.localhost', to: 'bob@b.localhost' }).map(describePresence)).toEqual([
			available,
			{ from: 'alice@a.localhost', to: 'bob@b.localhost', type: 'subscribed' },
			available,
			{ from: 'alice@a.localhost', to: 'bob@b.localhost', type: 'subscribe' },
		]);
	});

	it('resends the status a change made while the resend read the users (presence R9)', async () => {
		alice.status = 'offline';
		await changeSettings({ XMPP_Server_Presence_Enabled: false });
		const { release, reading } = holdNext(readUsersByIds);
		const since = inbound.length;
		try {
			await changeSettings({ XMPP_Server_Presence_Enabled: true });
			await reading();
			alice.status = 'online';
			await handlerOf('presence.status')({ user: { _id: alice._id, username: alice.username, status: alice.status } });
		} finally {
			release();
		}
		const toBob = () => presenceReceived(since, { from: 'alice@a.localhost', to: 'bob@b.localhost' });
		await waitFor(() => (toBob().length >= 2 ? true : undefined));
		// Anything else the resend sent reaches the peer before this answer
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		// The broadcast of the change, then the resend, both with the status alice has now
		const available = { from: 'alice@a.localhost', to: 'bob@b.localhost', ver: localUserCapsVer(true) };
		expect(toBob().map(describePresence)).toEqual([available, available]);
	});

	it('never leaves an older status last when two changes overtake each other (presence R1)', async () => {
		const { release, reading } = holdNext(readDirectMessagesOf);
		const since = inbound.length;
		const statusChange = (status: string) =>
			handlerOf('presence.status')({ user: { _id: alice._id, username: alice.username, status } }) as Promise<void>;
		let first: Promise<void> | undefined;
		try {
			alice.status = 'away';
			first = statusChange('away');
			await reading();
			alice.status = 'online';
			await statusChange('online');
		} finally {
			release();
		}
		await first;
		const toBob = () => presenceReceived(since, { from: 'alice@a.localhost', to: 'bob@b.localhost' });
		await waitFor(() => (toBob().length >= 2 ? true : undefined));
		// Anything else either change sent reaches the peer before this answer
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		const shown = toBob().map((presence) => presence.getChildText('show') ?? presence.attrs.type ?? 'online');
		expect(shown).toEqual(['online', 'online']);
	});

	it('ignores a subscription request to a username that does not exist (presence R3)', async () => {
		const since = inbound.length;
		const before = settled.length;

		await sendRaw(peer, xml('presence', { from: 'bob@b.localhost', to: 'nobody@a.localhost', type: 'subscribe' }));
		await handled('presence.subscriptionRequest', before);
		// Anything the service answered reaches the peer before this answer
		await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

		expect(presenceReceived(since, { from: 'nobody@a.localhost' }).map(describePresence)).toEqual([]);
	});

	it('sends nothing after subscribed when presence is turned off while subscribed waits for its route (presence R5)', async () => {
		let release!: () => void;
		const held = new Promise<void>((resolve) => {
			release = resolve;
		});
		const send = XMPPServer.prototype.sendSubscription;
		const hold = jest.spyOn(XMPPServer.prototype, 'sendSubscription').mockImplementationOnce(async function (
			this: XMPPServer,
			params: Parameters<XMPPServer['sendSubscription']>[0],
		) {
			await held;
			return send.call(this, params);
		});
		const since = inbound.length;
		const before = settled.length;
		try {
			await sendRaw(peer, xml('presence', { from: 'bob@b.localhost', to: 'alice@a.localhost', type: 'subscribe' }));
			await waitFor(() => (hold.mock.calls.length === 1 ? true : undefined));
			await changeSettings({ XMPP_Server_Presence_Enabled: false });
			release();
			await handled('presence.subscriptionRequest', before);
			// Anything else the answer sent reaches the peer before this one
			await discoInfo('bob@b.localhost/pc', 'alice@a.localhost');

			expect(presenceReceived(since, { to: 'bob@b.localhost' }).map(describePresence)).toEqual([
				{ from: 'alice@a.localhost', to: 'bob@b.localhost', type: 'subscribed' },
			]);
		} finally {
			release();
			hold.mockRestore();
			const restored = inbound.length;
			await changeSettings({ XMPP_Server_Presence_Enabled: true });
			expect(await presenceResent(restored, everyLocalUser.length)).toEqual(withCaps(everyLocalUser, localUserCapsVer(true)));
		}
	});

	it('clears every indicator shown when chat states are turned off (R12)', async () => {
		const since = typingShown().length;
		const frankTyping: UserActivity = { roomId: 'dmWithFrank', user: 'frank@b.localhost', isTyping: true };
		await showBobTyping();
		await sendChatState('frank@b.localhost/laptop', 'alice@a.localhost', 'composing');
		await waitForTyping(frankTyping, since);

		const shown = typingShown().length;
		await changeSettings({ XMPP_Server_Chat_States_Enabled: false });
		expect(typingShown().slice(shown)).toHaveLength(2);
		expect(typingShown().slice(shown)).toEqual(expect.arrayContaining([bobStopped, { ...frankTyping, isTyping: false }]));

		// Nothing is shown while they are off
		const handledSince = settled.length;
		await sendChatState('bob@b.localhost/pc', 'alice@a.localhost', 'composing');
		await handled('message.chatState', handledSince);
		await changeSettings({ XMPP_Server_Chat_States_Enabled: true });
		expect(typingShown()).toHaveLength(shown + 2);
	});

	it('turns chat states off and back on without restarting the listener (R12)', async () => {
		const core = coreOf();

		await changeSettings({ XMPP_Server_Chat_States_Enabled: false });
		expect(coreOf()).toBe(core);
		expect(featuresOf(await discoInfo('bob@b.localhost/pc', 'alice@a.localhost'))).not.toContain(NS_CHATSTATES);

		await changeSettings({ XMPP_Server_Chat_States_Enabled: true });
		expect(coreOf()).toBe(core);
		expect(featuresOf(await discoInfo('bob@b.localhost/pc', 'alice@a.localhost'))).toContain(NS_CHATSTATES);
	});

	it('clears every indicator when the server stops, whether XMPP is turned off or the listener restarts (R19)', async () => {
		await showBobTyping();
		await changeSettings({ XMPP_Server_Enabled: false });
		expect(service.isRunning()).toBe(false);
		expect(typingShown().at(-1)).toEqual(bobStopped);

		await changeSettings({ XMPP_Server_Enabled: true });
		await showBobTyping();
		const core = coreOf();
		const port = await freePort();
		ports.set('a.localhost', port);
		await changeSettings({ XMPP_Server_Port: port });
		expect(coreOf()).not.toBe(core);
		expect(typingShown().at(-1)).toEqual(bobStopped);
	});

	it('applies a change of the setting that comes with a restart of the listener (R12)', async () => {
		await showBobTyping();
		const core = coreOf();
		const port = await freePort();
		ports.set('a.localhost', port);

		await changeSettings({ XMPP_Server_Chat_States_Enabled: false, XMPP_Server_Port: port });

		expect(typingShown().at(-1)).toEqual(bobStopped);
		expect(coreOf()).not.toBe(core);
		expect(coreOf().getListeningPort()).toBe(port);
		expect(featuresOf(await discoInfo('bob@b.localhost/pc', 'alice@a.localhost'))).not.toContain(NS_CHATSTATES);
	});
});
