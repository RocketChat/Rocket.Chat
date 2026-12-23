import fs from 'node:fs';
import path from 'node:path';

import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import type { XMPPServerDelegates } from './config.js';
import type { XMPPServerEventMap } from './events.js';
import type { Logger } from './logger.js';
import { capsNodeOf, localUserCapsVer } from './xml/caps.js';
import { parseChatState } from './xml/chatStates.js';
import { NS_CAPS, NS_CHATSTATES, NS_CORRECT, NS_DISCO_INFO, NS_MUC } from './xml/namespaces.js';
import { XMPPServer } from './XMPPServer.js';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', name), 'utf8');

const makeServer = (options: { chatStatesEnabled?: boolean; delegates?: XMPPServerDelegates } = {}) =>
	new XMPPServer({
		domain: 'a.localhost',
		port: 0,
		bindAddress: '127.0.0.1',
		tls: { cert: fixture('a.localhost.cert.pem'), key: fixture('a.localhost.key.pem') },
		logger: silentLogger,
		...options,
	});

type Internals = { send: (stanza: Element) => Promise<void>; handleInboundStanza: (stanza: Element) => void };

/** A running server whose outbound stanzas are captured instead of sent, and which takes inbound stanzas as XML. */
const startCapturing = async (options: Parameters<typeof makeServer>[0] = {}) => {
	const server = makeServer(options);
	const internals = server as unknown as Internals;
	const sent: Element[] = [];
	jest.spyOn(internals, 'send').mockImplementation(async (stanza) => {
		sent.push(stanza);
	});
	await server.start();
	const receive = (stanza: string) => internals.handleInboundStanza(parse(stanza) as unknown as Element);
	return { server, sent, receive };
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

const ROOM_ID = 'team';
const ROOM = `${ROOM_ID}@conference.a.localhost`;
const OCCUPANT = 'dave@b.localhost/pc';
const inTeam = { kind: 'host-muc', roomId: ROOM_ID, nick: 'alice' } as const;

/** Hosts a room where `alice@a.localhost` is a member and a remote user is an occupant, and forgets what that sent. */
const hostTeam = async ({ server, sent, receive }: Awaited<ReturnType<typeof startCapturing>>) => {
	server.mucCreateRoom({ roomId: ROOM_ID });
	server.mucAddLocalOccupant({ roomId: ROOM_ID, localJid: 'alice@a.localhost', nick: 'alice' });
	receive(`<presence from='${OCCUPANT}' to='${ROOM}/dave'><x xmlns='${NS_MUC}'/></presence>`);
	await flush();
	sent.length = 0;
};

const sendToTeam = (server: XMPPServer, id: string, replaceId?: string) =>
	server.mucBroadcastMessage({ roomId: ROOM_ID, fromNick: 'alice', body: `text of ${id}`, id, replaceId });

const REMOTE_ROOM = 'team@conference.remote.tld';
const inRemoteTeam = { kind: 'remote-muc', localJid: 'alice@a.localhost', roomJid: REMOTE_ROOM } as const;

/** Joins a local member into a remote room under their username, has the room admit them, and forgets the join it sent. */
const joinRemoteTeam = async ({ server, sent, receive }: Awaited<ReturnType<typeof startCapturing>>, localJid = 'alice@a.localhost') => {
	const nick = localJid.split('@')[0];
	await server.mucJoinRemoteRoom({ localJid, roomJid: REMOTE_ROOM, nick });
	receive(
		`<presence from='${REMOTE_ROOM}/${nick}' to='${localJid}/rocketchat'><x xmlns='http://jabber.org/protocol/muc#user'><item affiliation='member' role='participant'/><status code='110'/></x></presence>`,
	);
	sent.length = 0;
};

const sendToRemoteTeam = (server: XMPPServer, id: string, replaceId?: string) =>
	server.mucSendToRemoteRoom({ localJid: 'alice@a.localhost', roomJid: REMOTE_ROOM, body: `text of ${id}`, id, replaceId });

describe('XMPPServer lifecycle', () => {
	it('derives the MUC domain from the configured subdomain', () => {
		const server = makeServer();
		expect(server.domain).toBe('a.localhost');
		expect(server.mucDomain).toBe('conference.a.localhost');
	});

	it('starts and stops, emitting lifecycle events', async () => {
		const server = makeServer();
		const events: string[] = [];
		server.on('server.started', () => events.push('started'));
		server.on('server.stopped', () => events.push('stopped'));

		expect(server.isRunning).toBe(false);
		await server.start();
		expect(server.isRunning).toBe(true);
		await server.stop();
		expect(server.isRunning).toBe(false);

		expect(events).toEqual(['started', 'stopped']);
	});

	it('is idempotent on repeated start/stop', async () => {
		const server = makeServer();
		await server.start();
		await server.start();
		await server.stop();
		await server.stop();
		expect(server.isRunning).toBe(false);
	});

	it('reports disconnected status for unknown domains', () => {
		const server = makeServer();
		expect(server.getConnectionStatus('remote.tld')).toBe('disconnected');
	});

	it('requires TLS material unless explicitly disabled', () => {
		// @ts-expect-error the guard is for callers the type cannot reach
		expect(() => new XMPPServer({ domain: 'x.localhost', logger: silentLogger })).toThrow(/TLS material is required/);
		expect(() => new XMPPServer({ domain: 'x.localhost', requireTls: false, logger: silentLogger })).not.toThrow();
	});
});

describe('XMPPServer remote rooms', () => {
	const join = { localJid: 'alice@a.localhost', roomJid: 'team@conference.remote.tld', nick: 'alice' };

	it('ends every remote room session when it stops, so a later start joins again', async () => {
		const server = makeServer();
		jest.spyOn(server as unknown as { send: () => Promise<void> }, 'send').mockResolvedValue();
		await server.start();
		await server.mucJoinRemoteRoom(join);
		expect(server.hasRemoteMucSession(join)).toBe(true);

		await server.stop();
		expect(server.hasRemoteMucSession(join)).toBe(false);

		await server.start();
		await server.mucJoinRemoteRoom(join);
		expect(server.hasRemoteMucSession(join)).toBe(true);
		await server.stop();
	});

	it('ends a session whose room JID names no room when it stops (remote-muc R4)', async () => {
		const { server } = await startCapturing();
		const noRoom = { ...join, roomJid: 'conference.remote.tld' };
		await server.mucJoinRemoteRoom(noRoom);

		await server.stop();

		expect(server.isRunning).toBe(false);
		expect(server.hasRemoteMucSession(noRoom)).toBe(false);
	});

	it('keeps no session when the join cannot be sent, so the next join tries again (remote-muc R5)', async () => {
		const server = makeServer();

		await expect(server.mucJoinRemoteRoom(join)).rejects.toThrow();
		expect(server.hasRemoteMucSession(join)).toBe(false);
		await expect(server.mucJoinRemoteRoom(join)).rejects.toThrow();
	});
});

describe('XMPPServer hosted rooms', () => {
	type Inbound = { handleInboundStanza: (stanza: Element) => void };

	it('removes an occupant whose invitation bounces, instead of taking the bounce for an invitation (hosted-muc R22)', async () => {
		const server = makeServer();
		const inbound = server as unknown as Inbound;
		const invites: unknown[] = [];
		const left: XMPPServerEventMap['muc.occupantLeft'][] = [];
		server.on('muc.inviteReceived', (event) => invites.push(event));
		server.on('muc.occupantLeft', (event) => left.push(event));
		server.mucCreateRoom({ roomId: 'team', public: true });
		const joined = new Promise((resolve) => server.once('muc.occupantJoined', resolve));
		inbound.handleInboundStanza(
			p(
				`<presence from='alice@remote.tld/pc' to='team@conference.a.localhost/alice'><x xmlns='http://jabber.org/protocol/muc'/></presence>`,
			),
		);
		await joined;

		inbound.handleInboundStanza(
			p(
				`<message from='alice@remote.tld/pc' to='team@conference.a.localhost' type='error'><x xmlns='http://jabber.org/protocol/muc#user'><invite from='diego@a.localhost'/></x><error type='wait'><recipient-unavailable xmlns='urn:ietf:params:xml:ns:xmpp-stanzas'/></error></message>`,
			),
		);

		expect(invites).toEqual([]);
		expect(left).toMatchObject([{ roomId: 'team', nick: 'alice', reason: 'unreachable' }]);
	});
});

describe('XMPPServer chat states in DMs', () => {
	const ALICE = 'alice@a.localhost';
	const BOB = 'bob@b.localhost';
	const toBob = { kind: 'dm', userJid: ALICE, partnerJid: BOB } as const;

	const message = (id: string, replaceId?: string) => ({ from: ALICE, to: BOB, body: `text of ${id}`, id, replaceId });
	const messageFromBob = (child: string) => `<message from='${BOB}/phone' to='${ALICE}' type='chat'>${child}</message>`;

	const chatStatesOf = (stanzas: Element[]) => stanzas.map((stanza) => parseChatState(stanza) ?? null);

	it('sends composing and paused alone, in a chat message from the user to the partner (R1, R16)', async () => {
		const { server, sent } = await startCapturing();

		await server.reportActivity({ ...toBob, typing: true });
		await server.reportActivity({ ...toBob, typing: true });
		await server.reportActivity({ ...toBob, typing: false });

		expect(sent.map((stanza) => stanza.toString())).toEqual([
			`<message from="${ALICE}" to="${BOB}" type="chat"><composing xmlns="${NS_CHATSTATES}"/></message>`,
			`<message from="${ALICE}" to="${BOB}" type="chat"><paused xmlns="${NS_CHATSTATES}"/></message>`,
		]);
		await server.stop();
	});

	it('keeps sending chat states to a partner after their receipt or read marker (R8)', async () => {
		const { server, sent, receive } = await startCapturing();

		await server.reportActivity({ ...toBob, typing: true });
		receive(messageFromBob("<received xmlns='urn:xmpp:receipts' id='m0'/>"));
		receive(messageFromBob("<displayed xmlns='urn:xmpp:chat-markers:0' id='m0'/>"));
		await server.reportActivity({ ...toBob, typing: false });
		await server.sendChatMessage(message('m1'));

		expect(chatStatesOf(sent)).toEqual(['composing', 'paused', 'active']);
		await server.stop();
	});

	it('stops chat states to a partner who replies without one, until they send one again (R8)', async () => {
		const { server, sent, receive } = await startCapturing();

		receive(messageFromBob('<body>before anything was sent</body>'));
		await server.sendChatMessage(message('m1'));
		receive(messageFromBob('<body>a reply without a chat state</body>'));
		await server.sendChatMessage(message('m2'));
		await server.reportActivity({ ...toBob, typing: true });
		receive(messageFromBob(`<active xmlns='${NS_CHATSTATES}'/>`));
		await server.reportActivity({ ...toBob, typing: true });

		expect(chatStatesOf(sent)).toEqual(['active', null, 'composing']);
		await server.stop();
	});

	it('puts no chat state on a DM, hosted-room or remote-room message while chat states are off (R12)', async () => {
		const capturing = await startCapturing({ chatStatesEnabled: false });
		const { server, sent } = capturing;
		await hostTeam(capturing);
		await joinRemoteTeam(capturing);

		await server.reportActivity({ ...toBob, typing: true });
		await server.reportActivity({ ...inTeam, typing: true });
		await server.reportActivity({ ...inRemoteTeam, typing: true });
		await server.sendChatMessage(message('m1'));
		await server.sendChatMessage(message('m2', 'm1'));
		sendToTeam(server, 'r1');
		sendToTeam(server, 'r2', 'r1');
		await sendToRemoteTeam(server, 'x1');
		await sendToRemoteTeam(server, 'x2', 'x1');
		server.setChatStatesEnabled(true);
		await server.sendChatMessage(message('m3'));
		sendToTeam(server, 'r3');
		await sendToRemoteTeam(server, 'x3');
		server.setChatStatesEnabled(false);
		await server.reportActivity({ ...toBob, typing: true });
		await server.reportActivity({ ...inTeam, typing: true });
		await server.reportActivity({ ...inRemoteTeam, typing: true });
		await server.sendChatMessage(message('m4'));
		sendToTeam(server, 'r4', 'r3');
		await sendToRemoteTeam(server, 'x4', 'x3');

		expect(sent.map((stanza) => [stanza.attrs.id, parseChatState(stanza) ?? null])).toEqual([
			['m1', null],
			['m2', null],
			['r1', null],
			['r2', null],
			['x1', null],
			['x2', null],
			['m3', 'active'],
			['r3', 'active'],
			['x3', 'active'],
			['m4', null],
			['r4', null],
			['x4', null],
		]);
		await server.stop();
	});

	it('drops chatstates from disco#info and changes ver when chat states are turned off at runtime (R12)', async () => {
		const { server, sent, receive } = await startCapturing({ delegates: { authorizeUserDisco: async () => true } });
		const ask = async (id: string, node?: string) => {
			receive(
				`<iq from='${BOB}/phone' to='${ALICE}' type='get' id='${id}'><query xmlns='${NS_DISCO_INFO}'${node ? ` node='${node}'` : ''}/></iq>`,
			);
			await flush();
			const answer = sent.find((stanza) => stanza.attrs.id === id);
			const features = answer
				?.getChild('query', NS_DISCO_INFO)
				?.getChildren('feature')
				.map((feature) => feature.attrs.var);
			return { type: answer?.attrs.type, features };
		};
		const verOn = localUserCapsVer(true);
		const verOff = localUserCapsVer(false);
		expect(verOff).not.toBe(verOn);

		expect((await ask('on')).features).toContain(NS_CHATSTATES);
		expect((await ask('on-node', capsNodeOf(verOn))).type).toBe('result');

		server.setChatStatesEnabled(false);

		const off = await ask('off');
		expect(off.type).toBe('result');
		expect(off.features).not.toContain(NS_CHATSTATES);
		expect((await ask('off-old-node', capsNodeOf(verOn))).type).toBe('error');
		expect((await ask('off-node', capsNodeOf(verOff))).type).toBe('result');
		await server.stop();
	});

	it('rejects activity and messages while the server is stopped, recording nothing (R8)', async () => {
		const { server, sent, receive } = await startCapturing();
		await server.stop();

		await expect(server.reportActivity({ ...toBob, typing: true })).rejects.toThrow();
		await expect(server.sendChatMessage(message('m1'))).rejects.toThrow();

		await server.start();
		receive(messageFromBob('<body>first message after the restart</body>'));
		await server.sendChatMessage(message('m2'));

		expect(chatStatesOf(sent)).toEqual(['active']);
		await server.stop();
	});

	describe('with the 15-second wait', () => {
		beforeEach(() => {
			jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		it('sends paused 15 seconds after the last typing report (R18)', async () => {
			const { server, sent } = await startCapturing();

			await server.reportActivity({ ...toBob, typing: true });
			jest.advanceTimersByTime(15_000);

			expect(sent.map((stanza) => stanza.toString())).toEqual([
				`<message from="${ALICE}" to="${BOB}" type="chat"><composing xmlns="${NS_CHATSTATES}"/></message>`,
				`<message from="${ALICE}" to="${BOB}" type="chat"><paused xmlns="${NS_CHATSTATES}"/></message>`,
			]);
			await server.stop();
		});

		it('cancels every wait when the server stops (R18)', async () => {
			const { server, sent } = await startCapturing();

			await server.reportActivity({ ...toBob, typing: true });
			await server.reportActivity({ kind: 'dm', userJid: 'carol@a.localhost', partnerJid: BOB, typing: true });
			await server.stop();
			jest.advanceTimersByTime(60_000);

			expect(chatStatesOf(sent)).toEqual(['composing', 'composing']);
		});
	});
});

describe('XMPPServer chat states in hosted rooms', () => {
	it("puts active on a member's correction in a hosted room and in a remote room (R11)", async () => {
		const capturing = await startCapturing();
		const { server, sent } = capturing;
		await hostTeam(capturing);
		await joinRemoteTeam(capturing);

		sendToTeam(server, 'm1');
		sendToTeam(server, 'm2', 'm1');
		await sendToRemoteTeam(server, 'x1');
		await sendToRemoteTeam(server, 'x2', 'x1');

		expect(
			sent.map((stanza) => [stanza.attrs.to, stanza.attrs.id, stanza.getChild('replace', NS_CORRECT)?.attrs.id, parseChatState(stanza)]),
		).toEqual([
			[OCCUPANT, 'm1', undefined, 'active'],
			[OCCUPANT, 'm2', 'm1', 'active'],
			[REMOTE_ROOM, 'x1', undefined, 'active'],
			[REMOTE_ROOM, 'x2', 'x1', 'active'],
		]);
		await server.stop();
	});

	it("sends a member's chat state from their nick to the room's remote occupants (R7)", async () => {
		const capturing = await startCapturing();
		const { server, sent } = capturing;
		await hostTeam(capturing);

		await server.reportActivity({ ...inTeam, typing: true });
		await server.reportActivity({ ...inTeam, typing: true });
		await server.reportActivity({ ...inTeam, typing: false });
		await server.reportActivity({ ...inTeam, roomId: 'not-hosted', typing: true });

		expect(sent.map((stanza) => stanza.toString())).toEqual([
			`<message from="${ROOM}/alice" to="${OCCUPANT}" type="groupchat"><composing xmlns="${NS_CHATSTATES}"/></message>`,
			`<message from="${ROOM}/alice" to="${OCCUPANT}" type="groupchat"><paused xmlns="${NS_CHATSTATES}"/></message>`,
		]);
		await server.stop();
	});

	describe('with the 15-second wait', () => {
		beforeEach(() => {
			jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		it("sends a member's paused to the hosted room's occupants after chat states are turned off (R18)", async () => {
			const capturing = await startCapturing();
			const { server, sent } = capturing;
			await hostTeam(capturing);

			await server.reportActivity({ ...inTeam, typing: true });
			server.setChatStatesEnabled(false);
			jest.advanceTimersByTime(10_000);
			// A report while chat states are off renews nothing
			await server.reportActivity({ ...inTeam, typing: true });
			jest.advanceTimersByTime(5_000);

			expect(sent.map((stanza) => stanza.toString())).toEqual([
				`<message from="${ROOM}/alice" to="${OCCUPANT}" type="groupchat"><composing xmlns="${NS_CHATSTATES}"/></message>`,
				`<message from="${ROOM}/alice" to="${OCCUPANT}" type="groupchat"><paused xmlns="${NS_CHATSTATES}"/></message>`,
			]);
			await server.stop();
		});

		it('sends no paused for a member who leaves the hosted room while typing (R18)', async () => {
			const capturing = await startCapturing();
			const { server, sent } = capturing;
			await hostTeam(capturing);

			await server.reportActivity({ ...inTeam, typing: true });
			server.mucRemoveLocalOccupant({ roomId: ROOM_ID, nick: 'alice' });
			jest.advanceTimersByTime(15_000);

			expect(sent.map((stanza) => [stanza.name, stanza.attrs.type, parseChatState(stanza) ?? null])).toEqual([
				['message', 'groupchat', 'composing'],
				['presence', 'unavailable', null],
			]);
			await server.stop();
		});
	});
});

describe('XMPPServer chat states in remote rooms', () => {
	const FROM_ALICE = 'alice@a.localhost/rocketchat';
	const fromRoom = (nick: string, child: string, to = FROM_ALICE) =>
		`<message from='${REMOTE_ROOM}/${nick}' to='${to}' type='groupchat'>${child}</message>`;

	it("sends a member's chat state to the remote room from their session (R7)", async () => {
		const capturing = await startCapturing();
		const { server, sent } = capturing;
		await joinRemoteTeam(capturing);

		await server.reportActivity({ ...inRemoteTeam, typing: true });
		await server.reportActivity({ ...inRemoteTeam, typing: true });
		await server.reportActivity({ ...inRemoteTeam, typing: false });

		expect(sent.map((stanza) => stanza.toString())).toEqual([
			`<message from="${FROM_ALICE}" to="${REMOTE_ROOM}" type="groupchat"><composing xmlns="${NS_CHATSTATES}"/></message>`,
			`<message from="${FROM_ALICE}" to="${REMOTE_ROOM}" type="groupchat"><paused xmlns="${NS_CHATSTATES}"/></message>`,
		]);
		await server.stop();
	});

	it('sends no chat state for a remote-room member without a session, and does not join (R7)', async () => {
		const capturing = await startCapturing();
		const { server, sent } = capturing;
		const carol = { ...inRemoteTeam, localJid: 'carol@a.localhost' };

		await server.reportActivity({ ...carol, typing: true });

		expect(sent).toEqual([]);
		expect(server.hasRemoteMucSession(carol)).toBe(false);

		// Nothing was recorded for her either: once she has a session, her typing goes out
		await joinRemoteTeam(capturing, carol.localJid);
		await server.reportActivity({ ...carol, typing: true });
		await server.reportActivity({ ...carol, typing: false });

		expect(sent.map((stanza) => [stanza.attrs.from, parseChatState(stanza)])).toEqual([
			['carol@a.localhost/rocketchat', 'composing'],
			['carol@a.localhost/rocketchat', 'paused'],
		]);
		await server.stop();
	});

	it("ignores a chat state the remote room reflects from any of our members' nicks (R10)", async () => {
		const capturing = await startCapturing();
		const { server, receive } = capturing;
		await joinRemoteTeam(capturing);
		await joinRemoteTeam(capturing, 'carol@a.localhost');
		const chatStates: unknown[] = [];
		const messages: unknown[] = [];
		server.on('muc.remoteChatState', ({ raw: _raw, ...event }) => chatStates.push(event));
		server.on('muc.remoteMessage', ({ fromNick, body, chatState }) => messages.push({ fromNick, body, chatState }));

		receive(
			`<presence from='${REMOTE_ROOM}/dave' to='${FROM_ALICE}'><x xmlns='http://jabber.org/protocol/muc#user'><item jid='dave@b.localhost/pc' affiliation='member' role='participant'/></x></presence>`,
		);
		for (const nick of ['alice', 'carol', 'dave']) {
			receive(fromRoom(nick, `<composing xmlns='${NS_CHATSTATES}'/>`));
			receive(fromRoom(nick, `<body>hi from ${nick}</body><active xmlns='${NS_CHATSTATES}'/>`));
		}

		expect(chatStates).toEqual([{ roomJid: REMOTE_ROOM, fromNick: 'dave', fromJid: 'dave@b.localhost', chatState: 'composing' }]);
		// Our own reflection is skipped as remote-muc R9 says; another member's message still reaches deduplication, without its chat state
		expect(messages).toEqual([
			{ fromNick: 'carol', body: 'hi from carol', chatState: undefined },
			{ fromNick: 'dave', body: 'hi from dave', chatState: 'active' },
		]);
		await server.stop();
	});

	it('stops speaking for a member the remote room removed, and no longer takes their nick for ours (remote-muc R16, R10)', async () => {
		const capturing = await startCapturing();
		const { server, sent, receive } = capturing;
		await joinRemoteTeam(capturing);
		await joinRemoteTeam(capturing, 'carol@a.localhost');
		const chatStates: string[] = [];
		server.on('muc.remoteChatState', ({ fromNick, chatState }) => chatStates.push(`${fromNick}:${chatState}`));

		receive(
			`<presence from='${REMOTE_ROOM}/alice' to='${FROM_ALICE}' type='unavailable'><x xmlns='http://jabber.org/protocol/muc#user'><item affiliation='none' role='none'/><status code='307'/><status code='110'/></x></presence>`,
		);
		await server.reportActivity({ ...inRemoteTeam, typing: true });
		await expect(sendToRemoteTeam(server, 'after-removal')).rejects.toThrow(/No session/);
		// What the service does before each message to a remote room: the removed session keeps the member out
		await server.mucJoinRemoteRoom({ localJid: 'alice@a.localhost', roomJid: REMOTE_ROOM, nick: 'alice' });
		// A remote user who takes the nick afterwards is not one of ours
		receive(fromRoom('alice', `<composing xmlns='${NS_CHATSTATES}'/>`, 'carol@a.localhost/rocketchat'));

		expect(sent).toEqual([]);
		expect(chatStates).toEqual(['alice:composing']);
		await server.stop();
	});

	describe('with the 15-second wait', () => {
		beforeEach(() => {
			jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		});

		afterEach(() => {
			jest.useRealTimers();
		});

		it("sends a member's paused to the remote room from their session (R18)", async () => {
			const capturing = await startCapturing();
			const { server, sent } = capturing;
			await joinRemoteTeam(capturing);

			await server.reportActivity({ ...inRemoteTeam, typing: true });
			jest.advanceTimersByTime(15_000);

			expect(sent.map((stanza) => stanza.toString())).toEqual([
				`<message from="${FROM_ALICE}" to="${REMOTE_ROOM}" type="groupchat"><composing xmlns="${NS_CHATSTATES}"/></message>`,
				`<message from="${FROM_ALICE}" to="${REMOTE_ROOM}" type="groupchat"><paused xmlns="${NS_CHATSTATES}"/></message>`,
			]);
			await server.stop();
		});

		it("forgets a member's last state and wait when they leave the remote room, so their typing once back sends composing (R17, R18)", async () => {
			const capturing = await startCapturing();
			const { server, sent, receive } = capturing;
			await joinRemoteTeam(capturing);

			await server.reportActivity({ ...inRemoteTeam, typing: true });
			await server.mucLeaveRemoteRoom(inRemoteTeam);
			jest.advanceTimersByTime(10_000);
			await server.mucJoinRemoteRoom({ ...inRemoteTeam, nick: 'alice' });
			receive(
				`<presence from='${REMOTE_ROOM}/alice' to='alice@a.localhost/rocketchat'><x xmlns='http://jabber.org/protocol/muc#user'><item affiliation='member' role='participant'/><status code='110'/></x></presence>`,
			);
			await server.reportActivity({ ...inRemoteTeam, typing: true });
			jest.advanceTimersByTime(10_000);

			expect(sent.map((stanza) => [stanza.name, stanza.attrs.type, parseChatState(stanza) ?? null])).toEqual([
				['message', 'groupchat', 'composing'],
				['presence', 'unavailable', null],
				['presence', undefined, null],
				['message', 'groupchat', 'composing'],
			]);
			await server.stop();
		});
	});
});

describe('XMPPServer caps on presence', () => {
	const ALICE = 'alice@a.localhost';
	const BOB = 'bob@b.localhost';
	const answeringUserDisco: XMPPServerDelegates = { authorizeUserDisco: async () => true };

	const capsOf = (stanza: Element) => stanza.getChild('c', NS_CAPS)?.attrs;
	const presence = (availability: 'available' | 'unavailable', id?: string) => ({ from: ALICE, to: BOB, availability, id });

	it('puts caps on presence only once authorizeUserDisco is set (R13)', async () => {
		const without = await startCapturing({ delegates: { authorizeMucJoin: async () => ({ allow: true }) } });
		await without.server.sendPresence(presence('available'));
		await without.server.sendPresence(presence('unavailable'));
		expect(without.sent.map(capsOf)).toEqual([undefined, undefined]);
		await without.server.stop();

		const { server, sent } = await startCapturing({ delegates: answeringUserDisco });
		await server.sendPresence({ ...presence('available'), show: 'away', status: 'at lunch' });
		await server.sendPresence(presence('unavailable'));

		const caps = `<c xmlns="${NS_CAPS}" hash="sha-1" node="https://rocket.chat" ver="${localUserCapsVer(true)}"/>`;
		expect(sent.map((stanza) => stanza.toString())).toEqual([
			`<presence from="${ALICE}" to="${BOB}"><show>away</show><status>at lunch</status>${caps}</presence>`,
			`<presence from="${ALICE}" to="${BOB}" type="unavailable">${caps}</presence>`,
		]);
		await server.stop();
	});

	it('puts the ver of the current features on presence as chat states are turned on and off at runtime (R13)', async () => {
		const { server, sent } = await startCapturing({ chatStatesEnabled: false, delegates: answeringUserDisco });

		await server.sendPresence(presence('available'));
		server.setChatStatesEnabled(true);
		await server.sendPresence(presence('available'));
		server.setChatStatesEnabled(false);
		await server.sendPresence(presence('unavailable'));

		expect(sent.map((stanza) => capsOf(stanza)?.ver)).toEqual([localUserCapsVer(false), localUserCapsVer(true), localUserCapsVer(false)]);
		await server.stop();
	});

	it('puts no caps on subscription presence (R13)', async () => {
		const { server, sent } = await startCapturing({ delegates: answeringUserDisco });

		for (const type of ['subscribe', 'subscribed', 'unsubscribe', 'unsubscribed'] as const) {
			await server.sendSubscription({ from: ALICE, to: BOB, type });
		}

		expect(sent.map((stanza) => stanza.toString())).toEqual([
			`<presence from="${ALICE}" to="${BOB}" type="subscribe"/>`,
			`<presence from="${ALICE}" to="${BOB}" type="subscribed"/>`,
			`<presence from="${ALICE}" to="${BOB}" type="unsubscribe"/>`,
			`<presence from="${ALICE}" to="${BOB}" type="unsubscribed"/>`,
		]);
		await server.stop();
	});

	it('carries the id of the probe a presence answers, and none when given none (presence R8)', async () => {
		const { server, sent } = await startCapturing({ delegates: answeringUserDisco });

		await server.sendPresence(presence('unavailable', 'probe-1'));
		await server.sendSubscription({ from: ALICE, to: BOB, type: 'unsubscribed', id: 'probe-2' });
		await server.sendPresence(presence('unavailable'));
		await server.sendSubscription({ from: ALICE, to: BOB, type: 'unsubscribed' });

		expect(sent.map((stanza) => stanza.attrs.id ?? null)).toEqual(['probe-1', 'probe-2', null, null]);
		await server.stop();
	});
});
