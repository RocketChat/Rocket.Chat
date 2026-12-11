import fs from 'node:fs';
import path from 'node:path';

import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import type { XMPPServerDelegates } from './config';
import type { XMPPServerEventMap } from './events';
import type { Logger } from './logger';
import { capsNodeOf, localUserCapsVer } from './xml/caps';
import { parseChatState } from './xml/chatStates';
import { NS_CHATSTATES, NS_CORRECT, NS_DISCO_INFO, NS_MUC } from './xml/namespaces';
import { XMPPServer } from './XMPPServer';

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

	it('puts no chat state on a DM or hosted-room message while chat states are off (R12)', async () => {
		const capturing = await startCapturing({ chatStatesEnabled: false });
		const { server, sent } = capturing;
		await hostTeam(capturing);

		await server.reportActivity({ ...toBob, typing: true });
		await server.reportActivity({ ...inTeam, typing: true });
		await server.sendChatMessage(message('m1'));
		await server.sendChatMessage(message('m2', 'm1'));
		sendToTeam(server, 'r1');
		sendToTeam(server, 'r2', 'r1');
		server.setChatStatesEnabled(true);
		await server.sendChatMessage(message('m3'));
		sendToTeam(server, 'r3');
		server.setChatStatesEnabled(false);
		await server.reportActivity({ ...toBob, typing: true });
		await server.reportActivity({ ...inTeam, typing: true });
		await server.sendChatMessage(message('m4'));
		sendToTeam(server, 'r4', 'r3');

		expect(sent.map((stanza) => [stanza.attrs.id, parseChatState(stanza) ?? null])).toEqual([
			['m1', null],
			['m2', null],
			['r1', null],
			['r2', null],
			['m3', 'active'],
			['r3', 'active'],
			['m4', null],
			['r4', null],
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
	it("puts active on a member's correction in a hosted room (R11)", async () => {
		const capturing = await startCapturing();
		const { server, sent } = capturing;
		await hostTeam(capturing);

		sendToTeam(server, 'm1');
		sendToTeam(server, 'm2', 'm1');

		expect(
			sent.map((stanza) => [stanza.attrs.to, stanza.attrs.id, stanza.getChild('replace', NS_CORRECT)?.attrs.id, parseChatState(stanza)]),
		).toEqual([
			[OCCUPANT, 'm1', undefined, 'active'],
			[OCCUPANT, 'm2', 'm1', 'active'],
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
