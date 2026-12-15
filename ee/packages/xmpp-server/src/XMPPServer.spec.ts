import fs from 'node:fs';
import path from 'node:path';

import type Element from 'ltx/lib/Element';

import { XMPPServer } from './XMPPServer';
import type { Logger } from './logger';
import { xml } from './xml/build';
import { NS_STANZA_ERRORS } from './xml/namespaces';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', name), 'utf8');

const makeServer = () =>
	new XMPPServer({
		domain: 'a.localhost',
		port: 0,
		bindAddress: '127.0.0.1',
		tls: { cert: fixture('a.localhost.cert.pem'), key: fixture('a.localhost.key.pem') },
		logger: silentLogger,
	});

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

describe('XMPPServer message errors', () => {
	it('answers a message it could not handle with internal-server-error, so the sender may send it again', async () => {
		const server = makeServer();
		const send = jest.spyOn(server as unknown as { send: (stanza: unknown) => Promise<void> }, 'send').mockResolvedValue(undefined);
		const message = xml('message', { from: 'alice@remote.tld/pc', to: 'bob@a.localhost', type: 'chat', id: 'm1' }, xml('body', {}, 'hi'));

		await server.failMessage(message);

		const [reply] = send.mock.calls[0] as [Element];
		expect(reply.attrs).toMatchObject({ from: 'bob@a.localhost', to: 'alice@remote.tld/pc', type: 'error', id: 'm1' });
		const error = reply.getChild('error');
		expect(error?.attrs.type).toBe('wait');
		expect(error?.getChild('internal-server-error', NS_STANZA_ERRORS)).toBeDefined();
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

	const selfPresence = () =>
		xml(
			'presence',
			{ from: 'team@conference.remote.tld/alice', to: 'alice@a.localhost/rocketchat' },
			xml(
				'x',
				{ xmlns: 'http://jabber.org/protocol/muc#user' },
				xml('item', { affiliation: 'member', role: 'participant' }),
				xml('status', { code: '110' }),
			),
		);
	const inbound = (server: XMPPServer, stanza: Element) =>
		(server as unknown as { handleInboundStanza: (stanza: Element) => void }).handleInboundStanza(stanza);
	const settle = async () => {
		for (let i = 0; i < 5; i++) {
			await Promise.resolve();
		}
	};

	it("joins again when a remote room refuses our member's message, and says the session was lost (fmn-spiral-6 room-rejoin R3, R5)", async () => {
		const server = makeServer();
		const send = jest.spyOn(server as unknown as { send: (stanza: Element) => Promise<void> }, 'send').mockResolvedValue();
		const lost = jest.fn();
		server.on('muc.remoteSessionLost', lost);
		await server.mucJoinRemoteRoom(join);
		inbound(server, selfPresence());

		inbound(
			server,
			xml(
				'message',
				{ from: 'team@conference.remote.tld', to: 'alice@a.localhost/xmpp', type: 'error', id: 'm1' },
				xml('error', { type: 'modify' }, xml('not-acceptable', { xmlns: NS_STANZA_ERRORS })),
			),
		);
		await settle();

		const joins = send.mock.calls.map(([stanza]) => stanza).filter((stanza) => stanza.name === 'presence');
		expect(joins.map((presence) => presence.attrs.to)).toEqual(['team@conference.remote.tld/alice', 'team@conference.remote.tld/alice']);
		expect(lost).toHaveBeenCalledWith({ roomJid: join.roomJid, localJid: join.localJid });
		expect(server.hasRemoteMucSession(join)).toBe(true);
	});

	it('self-pings the remote rooms of a domain that connects to us (fmn-spiral-6 room-rejoin R4)', async () => {
		const server = makeServer();
		jest.spyOn(server as unknown as { send: (stanza: Element) => Promise<void> }, 'send').mockResolvedValue();
		const requestIq = jest.spyOn(server, 'requestIq').mockImplementation(async (iq) => iq);
		await server.mucJoinRemoteRoom(join);
		await server.mucJoinRemoteRoom({ ...join, roomJid: 'team@conference.other.tld' });
		inbound(server, selfPresence());
		inbound(
			server,
			xml('presence', { ...selfPresence().attrs, from: 'team@conference.other.tld/alice' }, ...selfPresence().getChildElements()),
		);

		const { emitter } = server as unknown as { emitter: { emit: (type: string, event: unknown) => void } };
		emitter.emit('connection.established', { domain: 'remote.tld', direction: 'outbound', tls: true });
		expect(requestIq).not.toHaveBeenCalled();
		emitter.emit('connection.established', { domain: 'remote.tld', direction: 'inbound', tls: true });
		await settle();

		expect(requestIq.mock.calls.map(([iq]) => iq.attrs.to)).toEqual(['team@conference.remote.tld/alice']);
	});

	it('keeps a start-up join that cannot be sent, and sends it when the room domain connects (fmn-spiral-6 room-rejoin R7)', async () => {
		const server = makeServer();
		const send = jest
			.spyOn(server as unknown as { send: (stanza: Element) => Promise<void> }, 'send')
			.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
		send.mockResolvedValue();

		await expect(server.mucJoinRemoteRoom({ ...join, untilAccepted: true })).resolves.toBeUndefined();
		expect(server.hasRemoteMucSession(join)).toBe(true);

		const { emitter } = server as unknown as { emitter: { emit: (type: string, event: unknown) => void } };
		emitter.emit('connection.established', { domain: 'remote.tld', direction: 'inbound', tls: true });
		await settle();

		expect(send.mock.calls.map(([stanza]) => stanza.attrs.to)).toEqual([
			'team@conference.remote.tld/alice',
			'team@conference.remote.tld/alice',
		]);
		await server.mucLeaveRemoteRoom(join);
	});

	it('keeps no session when the join cannot be sent, so the next join tries again (remote-muc R5)', async () => {
		const server = makeServer();

		await expect(server.mucJoinRemoteRoom(join)).rejects.toThrow();
		expect(server.hasRemoteMucSession(join)).toBe(false);
		await expect(server.mucJoinRemoteRoom(join)).rejects.toThrow();
	});
});
