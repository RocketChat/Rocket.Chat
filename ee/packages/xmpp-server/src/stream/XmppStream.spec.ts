import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';

import { XmppStream } from './XmppStream';
import type { Logger } from '../logger';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

describe('XmppStream.upgradeToTls', () => {
	beforeEach(() => {
		jest.useFakeTimers();
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it.each([
		['inbound', true],
		['outbound', false],
	])('rejects an %s upgrade whose TLS material cannot be loaded, and leaves nothing behind (s2s-connectivity R3)', async (_, isServer) => {
		const socket = new net.Socket();
		const stream = new XmppStream(socket, { logger: silentLogger });

		await expect(stream.upgradeToTls({ isServer, cert: 'not a certificate', key: 'not a key' })).rejects.toThrow();

		expect(socket.destroyed).toBe(true);
		expect(() => jest.advanceTimersByTime(60_000)).not.toThrow();
	});
});

describe('XmppStream.upgradeToTls on the receiving side', () => {
	const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '..', '..', 'tests', 'fixtures', name), 'utf8');

	/** Upgrades an accepted connection and returns how the receiving side judged the certificate the peer presented. */
	const acceptFrom = async (peerTrusted: boolean): Promise<boolean | undefined> => {
		const server = net.createServer();
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		const { port } = server.address() as net.AddressInfo;
		const accepted = new Promise<XmppStream>((resolve) =>
			server.once('connection', (socket) => resolve(new XmppStream(socket, { logger: silentLogger }))),
		);

		const client = net.connect(port, '127.0.0.1');
		const stream = await accepted;
		const upgraded = stream.upgradeToTls({
			isServer: true,
			cert: fixture('b.localhost.cert.pem'),
			key: fixture('b.localhost.key.pem'),
			...(peerTrusted && { ca: fixture('a.localhost.cert.pem') }),
		});
		const peer = tls.connect({
			socket: client,
			servername: 'b.localhost',
			cert: fixture('a.localhost.cert.pem'),
			key: fixture('a.localhost.key.pem'),
			rejectUnauthorized: false,
		});
		try {
			return (await upgraded).authorized;
		} finally {
			peer.destroy();
			stream.destroy();
			server.close();
		}
	};

	it('verifies the certificate an inbound peer presents against the trusted authorities (s2s-connectivity R4)', async () => {
		await expect(acceptFrom(true)).resolves.toBe(true);
		await expect(acceptFrom(false)).resolves.toBe(false);
	});
});
