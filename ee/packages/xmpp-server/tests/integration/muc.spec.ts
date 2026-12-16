import fs from 'node:fs';
import path from 'node:path';

import type Element from 'ltx/lib/Element';

import type { XMPPServerEventMap } from '../../src/events';
import type { Logger } from '../../src/logger';
import type { XmppDnsResolver } from '../../src/s2s/dnsResolver';
import { XMPPServer } from '../../src/XMPPServer';

jest.setTimeout(30000);

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '..', 'fixtures', name), 'utf8');

/**
 * Exercises the MUC protocol over real S2S: server A hosts a room, and a user on
 * server B joins it, then messages flow both ways. No external peer required.
 */
describe('MUC integration: hosted room joined across servers', () => {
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
		// The MUC service domain resolves to the same host as the server domain
		ports.set(server.mucDomain, server.getListeningPort() as number);
		return server;
	};

	let hostServer: XMPPServer;
	let remoteServer: XMPPServer;

	beforeAll(async () => {
		hostServer = await startServer('a.localhost');
		remoteServer = await startServer('b.localhost');
	});

	afterAll(async () => {
		await hostServer.stop();
		await remoteServer.stop();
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

	// Every local member of a mirrored room must be able to speak, not only the one who accepted the invite
	it('gives every local user of a remote room their own session (remote-muc R2, R8)', async () => {
		hostServer.mucCreateRoom({ roomId: 'crowd', public: true });

		const roomJid = `crowd@${hostServer.mucDomain}`;
		const hostSideJoins: string[] = [];
		const hostMessages: string[] = [];
		hostServer.on('muc.occupantJoined', (e) => hostSideJoins.push(e.nick));
		hostServer.on('muc.messageReceived', (e) => hostMessages.push(`${e.fromNick}:${e.body}`));

		await remoteServer.mucJoinRemoteRoom({ localJid: 'carol@b.localhost', roomJid, nick: 'carol' });
		await remoteServer.mucJoinRemoteRoom({ localJid: 'dave@b.localhost', roomJid, nick: 'dave' });
		await waitFor(() => (hostSideJoins.includes('carol') && hostSideJoins.includes('dave') ? true : undefined));

		await remoteServer.mucSendToRemoteRoom({ localJid: 'dave@b.localhost', roomJid, body: 'from dave', id: 'g2' });
		expect(await waitFor(() => hostMessages.find((m) => m === 'dave:from dave'))).toBe('dave:from dave');

		// A user with no session must fail loudly instead of dropping the message
		await expect(remoteServer.mucSendToRemoteRoom({ localJid: 'erin@b.localhost', roomJid, body: 'lost' })).rejects.toThrow(/No session/);
	});

	// Known defect: ../../docs/specs/remote-muc.md#d3-a-member-the-room-removes-keeps-speaking-in-it
	it.skip('sends nothing more to a room that kicked our member (remote-muc D3)', async () => {
		hostServer.mucCreateRoom({ roomId: 'strict', public: true });
		const roomJid = `strict@${hostServer.mucDomain}`;
		const joined: string[] = [];
		const left: string[] = [];
		hostServer.on('muc.occupantJoined', (e) => e.roomId === 'strict' && joined.push(e.nick));
		remoteServer.on('muc.remoteOccupantLeft', (e) => e.roomJid === roomJid && left.push(e.nick));

		const reached: Element[] = [];
		const routed = hostServer as unknown as { handleInboundStanza: (stanza: Element) => void };
		const handle = routed.handleInboundStanza.bind(hostServer);
		routed.handleInboundStanza = (stanza) => {
			reached.push(stanza);
			handle(stanza);
		};
		try {
			// carol is the only member of ours in the room, so only her session sees her leave
			await remoteServer.mucJoinRemoteRoom({ localJid: 'carol@b.localhost', roomJid, nick: 'carol' });
			await waitFor(() => (joined.includes('carol') ? true : undefined));

			hostServer.mucKickOccupant({ roomId: 'strict', nick: 'carol' });
			await waitFor(() => (left.includes('carol') ? true : undefined));
			const kicked = reached.length;
			await remoteServer
				.mucSendToRemoteRoom({ localJid: 'carol@b.localhost', roomJid, body: 'after the kick', id: 'kicked-1' })
				.catch(() => undefined);
			// Anything carol's session sent before this join reaches the room first
			await remoteServer.mucJoinRemoteRoom({ localJid: 'dave@b.localhost', roomJid, nick: 'dave' });
			await waitFor(() => (joined.includes('dave') ? true : undefined));

			const fromCarol = reached
				.slice(kicked)
				.filter((stanza) => stanza.name === 'message' && stanza.attrs.from?.startsWith('carol@b.localhost'));
			expect(fromCarol).toEqual([]);
		} finally {
			delete (routed as { handleInboundStanza?: unknown }).handleInboundStanza;
		}
	});

	it('reports the real JID a room discloses for the sender, but never one on our own domain (remote-muc R6)', async () => {
		hostServer.mucCreateRoom({ roomId: 'disclosing', public: true });
		hostServer.mucAddLocalOccupant({ roomId: 'disclosing', localJid: 'diego@a.localhost', nick: 'diego' });

		const roomJid = `disclosing@${hostServer.mucDomain}`;
		const hostSideJoins: string[] = [];
		const remoteMessages: { fromNick: string; fromJid?: string; body: string }[] = [];
		hostServer.on('muc.occupantJoined', (e) => hostSideJoins.push(e.nick));
		remoteServer.on('muc.remoteMessage', (e) => {
			if (e.roomJid === roomJid) {
				remoteMessages.push({ fromNick: e.fromNick, fromJid: e.fromJid, body: e.body });
			}
		});

		await remoteServer.mucJoinRemoteRoom({ localJid: 'frank@b.localhost', roomJid, nick: 'frank' });
		await remoteServer.mucJoinRemoteRoom({ localJid: 'grace@b.localhost', roomJid, nick: 'grace' });
		await waitFor(() => (hostSideJoins.includes('frank') && hostSideJoins.includes('grace') ? true : undefined));

		hostServer.mucBroadcastMessage({ roomId: 'disclosing', fromNick: 'diego', body: 'from diego', id: 'd1' });
		await waitFor(() => (remoteMessages.filter((m) => m.body === 'from diego').length === 2 ? true : undefined));
		expect(remoteMessages.filter((m) => m.body === 'from diego').map((m) => m.fromJid)).toEqual(['diego@a.localhost', 'diego@a.localhost']);

		// The room reflects grace's message to frank's session, naming a JID on frank's own domain
		await remoteServer.mucSendToRemoteRoom({ localJid: 'grace@b.localhost', roomJid, body: 'from grace', id: 'g3' });
		const reflected = await waitFor(() => remoteMessages.find((m) => m.body === 'from grace'));
		expect(reflected).toMatchObject({ fromNick: 'grace', fromJid: undefined });
	});

	it('invites a remote user into a hosted room and lets them accept (hosted-muc R11, remote-muc R1)', async () => {
		hostServer.mucCreateRoom({ roomId: 'invited', public: false });
		hostServer.mucAddLocalOccupant({
			roomId: 'invited',
			localJid: 'diego@a.localhost',
			nick: 'diego',
			role: 'moderator',
		});

		const roomJid = `invited@${hostServer.mucDomain}`;
		const localAlice = 'alice@b.localhost';
		const invites: { roomJid: string; fromJid: string; toLocalJid: string }[] = [];
		const hostSideJoins: string[] = [];

		remoteServer.on('muc.inviteReceived', (e) => invites.push(e));
		hostServer.on('muc.occupantJoined', (e) => hostSideJoins.push(e.nick));

		hostServer.mucInvite({ roomId: 'invited', inviteeJid: localAlice, inviterJid: 'diego@a.localhost', reason: 'join us' });

		const invite = await waitFor(() => invites.find((i) => i.roomJid === roomJid));
		expect(invite).toMatchObject({ toLocalJid: localAlice, fromJid: 'diego@a.localhost' });

		// Accepting the invite is a plain join of the advertised room
		await remoteServer.mucJoinRemoteRoom({ localJid: localAlice, roomJid: invite.roomJid, nick: 'alice' });
		await waitFor(() => (hostSideJoins.includes('alice') ? true : undefined));

		expect(hostServer.listMucOccupants('invited')?.map((o) => o.nick)).toEqual(expect.arrayContaining(['diego', 'alice']));
	});

	it('lets a remote user join a hosted room and exchange groupchat (hosted-muc R4, R13, R14)', async () => {
		hostServer.mucCreateRoom({ roomId: 'team', public: true });

		const roomJid = `team@${hostServer.mucDomain}`;
		const localBob = 'bob@b.localhost';

		const joined: string[] = [];
		const hostSideJoins: string[] = [];
		const remoteMessages: string[] = [];
		const hostMessages: string[] = [];

		remoteServer.on('muc.remoteJoined', (e) => joined.push(e.roomJid));
		remoteServer.on('muc.remoteMessage', (e) => remoteMessages.push(`${e.fromNick}:${e.body}`));
		hostServer.on('muc.occupantJoined', (e) => hostSideJoins.push(e.nick));
		hostServer.on('muc.messageReceived', (e) => hostMessages.push(`${e.fromNick}:${e.body}`));

		await remoteServer.mucJoinRemoteRoom({ localJid: localBob, roomJid, nick: 'bob' });

		await waitFor(() => (hostSideJoins.includes('bob') ? true : undefined));
		await waitFor(() => (joined.includes(roomJid) ? true : undefined));

		hostServer.mucBroadcastMessage({ roomId: 'team', fromNick: 'system', body: 'welcome' });
		const received = await waitFor(() => remoteMessages.find((m) => m.endsWith(':welcome')));
		expect(received).toBe('system:welcome');

		await remoteServer.mucSendToRemoteRoom({ localJid: localBob, roomJid, body: 'hello all', id: 'g1' });
		const hostSaw = await waitFor(() => hostMessages.find((m) => m === 'bob:hello all'));
		expect(hostSaw).toBe('bob:hello all');
	});

	// After the tests above: stopping the remote server ends the S2S sessions they rely on.
	it('removes an occupant once the room cannot reach their server, but not when the connection merely closes (hosted-muc R22)', async () => {
		hostServer.mucCreateRoom({ roomId: 'dropped', public: true });

		const roomJid = `dropped@${hostServer.mucDomain}`;
		const hostSideLeaves: XMPPServerEventMap['muc.occupantLeft'][] = [];
		const lostOutbound: string[] = [];
		hostServer.on('muc.occupantLeft', (e) => hostSideLeaves.push(e));
		hostServer.on('connection.lost', (e) => e.direction === 'outbound' && lostOutbound.push(e.domain));

		const remoteSideJoins: string[] = [];
		remoteServer.on('muc.remoteJoined', (e) => remoteSideJoins.push(e.roomJid));

		await remoteServer.mucJoinRemoteRoom({ localJid: 'heidi@b.localhost', roomJid, nick: 'heidi' });
		// The join completes over the room's own connection to b.localhost, which must be up before b goes away
		await waitFor(() => (remoteSideJoins.includes(roomJid) ? true : undefined));

		await remoteServer.stop();
		await waitFor(() => (lostOutbound.includes('b.localhost') ? true : undefined));
		expect(hostServer.listMucOccupants('dropped')?.map((o) => o.nick)).toContain('heidi');

		hostServer.mucBroadcastMessage({ roomId: 'dropped', fromNick: 'system', body: 'anyone there?' });

		const left = await waitFor(() => hostSideLeaves.find((e) => e.roomId === 'dropped'));
		expect(left).toMatchObject({ nick: 'heidi', reason: 'unreachable' });
		expect(hostServer.listMucOccupants('dropped')?.map((o) => o.nick)).not.toContain('heidi');
	});

	it('removes nobody when the hosting server stops while stanzas to an unreachable occupant wait (hosted-muc R22)', async () => {
		// Its own pair of servers, so no connection opened by the tests above carries its stanzas
		const sharedPorts = new Map(ports);
		let ivansHost: XMPPServer | undefined;
		let ivansServer: XMPPServer | undefined;
		try {
			ivansHost = await startServer('a.localhost');
			ivansServer = await startServer('b.localhost');
			ivansHost.mucCreateRoom({ roomId: 'stopping', public: true });

			const roomJid = `stopping@${ivansHost.mucDomain}`;
			const hostSideLeaves: XMPPServerEventMap['muc.occupantLeft'][] = [];
			const lostOutbound: string[] = [];
			ivansHost.on('muc.occupantLeft', (e) => hostSideLeaves.push(e));
			ivansHost.on('connection.lost', (e) => e.direction === 'outbound' && lostOutbound.push(e.domain));

			const remoteSideJoins: string[] = [];
			ivansServer.on('muc.remoteJoined', (e) => remoteSideJoins.push(e.roomJid));

			await ivansServer.mucJoinRemoteRoom({ localJid: 'ivan@b.localhost', roomJid, nick: 'ivan' });
			// The join completes over the room's own connection to b.localhost, which must be up before b goes away
			await waitFor(() => (remoteSideJoins.includes(roomJid) ? true : undefined));

			await ivansServer.stop();
			await waitFor(() => (lostOutbound.includes('b.localhost') ? true : undefined));

			// Queued while the route to the stopped server reconnects, then abandoned by the stop
			ivansHost.mucBroadcastMessage({ roomId: 'stopping', fromNick: 'system', body: 'anyone there?' });
			await ivansHost.stop();
			await new Promise((resolve) => setTimeout(resolve, 100));

			expect(hostSideLeaves.filter((e) => e.roomId === 'stopping')).toEqual([]);
		} finally {
			await Promise.allSettled([ivansServer?.stop(), ivansHost?.stop()]);
			sharedPorts.forEach((port, domain) => ports.set(domain, port));
		}
	});
});
