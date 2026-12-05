import fs from 'node:fs';
import path from 'node:path';

import { Emitter } from '@rocket.chat/emitter';
import type Element from 'ltx/lib/Element';

import { resolveConfig } from '../../src/config';
import type { XMPPServerConfig } from '../../src/config';
import type { XMPPServerEventMap } from '../../src/events';
import type { Logger } from '../../src/logger';
import { S2SManager } from '../../src/s2s/S2SManager';
import type { XmppDnsResolver } from '../../src/s2s/dnsResolver';
import { xml } from '../../src/xml/build';

jest.setTimeout(30000);

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const fixture = (name: string) => fs.readFileSync(path.join(__dirname, '..', 'fixtures', name), 'utf8');

type TestServer = {
	manager: S2SManager;
	events: Emitter<XMPPServerEventMap>;
	received: Element[];
	rejections: XMPPServerEventMap['tls.peerRejected'][];
	lost: XMPPServerEventMap['connection.lost'][];
};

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
				reject(new Error('Timed out waiting for condition'));
			}
		}, 25);
	});

describe('transport security under the FMN Spiral 6 profile (fmn-spiral-6 transport-security)', () => {
	const ports = new Map<string, number>();
	const started: TestServer[] = [];

	const loopbackResolver: XmppDnsResolver = async (domain) => {
		const port = ports.get(domain);
		if (!port) {
			throw new Error(`No test route for domain ${domain}`);
		}
		return [{ host: '127.0.0.1', port }];
	};

	const startServer = async (domain: string, options: Partial<XMPPServerConfig> & { trust?: string[] } = {}): Promise<TestServer> => {
		const { trust, ...config } = options;
		const events = new Emitter<XMPPServerEventMap>();
		const server: TestServer = { manager: undefined as unknown as S2SManager, events, received: [], rejections: [], lost: [] };
		events.on('tls.peerRejected', (rejection) => server.rejections.push(rejection));
		events.on('connection.lost', (lost) => server.lost.push(lost));

		server.manager = new S2SManager({
			config: resolveConfig({
				domain,
				port: 0,
				bindAddress: '127.0.0.1',
				tls: {
					cert: fixture(`${domain}.cert.pem`),
					key: fixture(`${domain}.key.pem`),
					...(trust && { ca: trust.map((peer) => fixture(`${peer}.cert.pem`)) }),
				},
				dialbackSecret: `secret-of-${domain}`,
				connectTimeoutMs: 5000,
				tlsProfile: 'fmn-spiral-6',
				logger: silentLogger,
				...config,
			}),
			logger: silentLogger,
			resolver: loopbackResolver,
			events,
			onStanza: (stanza) => {
				server.received.push(stanza);
			},
		});

		await server.manager.startListener();
		ports.set(domain, server.manager.listeningPort as number);
		started.push(server);
		return server;
	};

	afterEach(async () => {
		await Promise.all(started.splice(0).map((server) => server.manager.stopAll()));
		ports.clear();
	});

	const sendAtoB = (a: TestServer, id: string) =>
		a.manager.sendStanza(xml('message', { from: 'alice@a.localhost', to: 'bob@b.localhost', type: 'chat', id }, xml('body', {}, id)));

	it('refuses a peer whose certificate it does not trust, and reports it (R2, R4)', async () => {
		const a = await startServer('a.localhost');
		await startServer('b.localhost');

		sendAtoB(a, 'm1').catch(() => undefined);

		const rejection = await waitFor(() => a.rejections[0]);
		expect(rejection).toMatchObject({ domain: 'b.localhost', direction: 'outbound', reason: 'untrusted-certificate' });
	});

	it('refuses, on the receiving side, a dialback from a peer whose certificate it does not trust (R2, R4)', async () => {
		// A trusts B, so A goes on to dialback; B does not trust A and must refuse it despite the dialback key
		const a = await startServer('a.localhost', { trust: ['b.localhost'] });
		const b = await startServer('b.localhost');

		sendAtoB(a, 'm2').catch(() => undefined);

		const rejection = await waitFor(() => b.rejections[0]);
		expect(rejection).toMatchObject({ domain: 'a.localhost', direction: 'inbound', reason: 'untrusted-certificate' });
		expect(b.received.some((el) => el.attrs.id === 'm2')).toBe(false);
	});

	it("delivers between peers that trust each other's certificates, authenticated by them (R1, R2)", async () => {
		const a = await startServer('a.localhost', { trust: ['b.localhost'] });
		const b = await startServer('b.localhost', { trust: ['a.localhost'] });
		const established: string[] = [];
		b.events.on('connection.established', (e) => established.push(`${e.direction}:${e.domain}:${e.authMethod}`));

		await sendAtoB(a, 'm3');

		const message = await waitFor(() => b.received.find((el) => el.attrs.id === 'm3'));
		expect(message.getChildText('body')).toBe('m3');
		expect(established).toEqual(['inbound:a.localhost:sasl-external']);
		expect(a.rejections).toEqual([]);
		expect(b.rejections).toEqual([]);
	});

	it('ends a session once it reaches its maximum age (R5)', async () => {
		const a = await startServer('a.localhost', { trust: ['b.localhost'], maxSessionAgeMs: 400 });
		const b = await startServer('b.localhost', { trust: ['a.localhost'], maxSessionAgeMs: 400 });

		await sendAtoB(a, 'm4');
		await waitFor(() => b.received.find((el) => el.attrs.id === 'm4'));

		await expect(
			waitFor(() => a.lost.find((lost) => lost.domain === 'b.localhost' && lost.direction === 'outbound')),
		).resolves.toBeDefined();
		await expect(
			waitFor(() => b.lost.find((lost) => lost.domain === 'a.localhost' && lost.direction === 'inbound')),
		).resolves.toBeDefined();
	});
});
