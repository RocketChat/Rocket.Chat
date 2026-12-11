import fs from 'node:fs';
import path from 'node:path';

import { XMPPServer } from '../../src/XMPPServer';
import type { IncomingChatMessage } from '../../src/events';
import type { Logger } from '../../src/logger';
import type { XmppDnsResolver } from '../../src/s2s/dnsResolver';

jest.setTimeout(30000);

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '..', 'fixtures', name), 'utf8');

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
