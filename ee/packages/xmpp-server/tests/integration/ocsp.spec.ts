import http from 'node:http';
import net from 'node:net';
import tls from 'node:tls';

import { Emitter } from '@rocket.chat/emitter';
import jsrsasign from 'jsrsasign';
import type Element from 'ltx/lib/Element';

import { resolveConfig } from '../../src/config';
import type { XMPPServerConfig } from '../../src/config';
import type { XMPPServerEventMap } from '../../src/events';
import type { Logger } from '../../src/logger';
import { S2SManager } from '../../src/s2s/S2SManager';
import type { XmppDnsResolver } from '../../src/s2s/dnsResolver';
import { OcspChecker } from '../../src/s2s/ocsp';
import { XmppStream } from '../../src/stream/XmppStream';
import { xml } from '../../src/xml/build';
import { authority, ocspResponse, revocationList, serverCertificate } from '../fixtures/pki';
import type { Party } from '../fixtures/pki';

jest.setTimeout(30000);

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

type OcspRequestParser = { getOCSPRequest(hex: string): { array: Array<{ sbjsn: string }> } };
const { OCSPParser } = jsrsasign.KJUR.asn1.ocsp as unknown as { OCSPParser: new () => OcspRequestParser };

const generalizedTime = (ms: number): string => `${new Date(ms).toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z`;

type TestServer = {
	manager: S2SManager;
	received: Element[];
	rejections: XMPPServerEventMap['tls.peerRejected'][];
	established: string[];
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

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('OCSP under the FMN Spiral 6 profile (fmn-spiral-6 transport-security)', () => {
	const ca = authority('OCSP Integration CA');
	const ports = new Map<string, number>();
	const started: TestServer[] = [];

	/** What the responder says of each serial; a serial it does not know gets no answer at all */
	const statuses = new Map<string, 'good' | 'revoked'>();
	const asked: string[] = [];
	let responder: http.Server;
	let responderUrl: string;
	let unreachableUrl: string;
	let certificates: { a: Party; b: Party; aUnreachable: Party; bUnreachable: Party };

	beforeAll(async () => {
		responder = http.createServer((req, res) => {
			const chunks: Buffer[] = [];
			req.on('data', (chunk: Buffer) => chunks.push(chunk));
			req.on('end', () => {
				const serial = new OCSPParser().getOCSPRequest(Buffer.concat(chunks).toString('hex')).array[0].sbjsn;
				asked.push(serial);
				const subject = [certificates.a, certificates.b].find((party) => new jsrsasign.X509(party.cert).getSerialNumberHex() === serial);
				const status = statuses.get(serial);
				if (!subject || !status) {
					res.writeHead(500).end();
					return;
				}
				const now = Date.now();
				res.writeHead(200, { 'content-type': 'application/ocsp-response' });
				res.end(
					ocspResponse({
						issuer: ca,
						subject: subject.cert,
						status,
						thisUpdate: generalizedTime(now - 60_000),
						nextUpdate: generalizedTime(now + 60 * 60_000),
					}),
				);
			});
		});
		await new Promise<void>((resolve) => responder.listen(0, '127.0.0.1', resolve));
		responderUrl = `http://127.0.0.1:${(responder.address() as net.AddressInfo).port}/`;

		// A port nothing listens on, for a responder that cannot be reached
		const closed = net.createServer();
		await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
		unreachableUrl = `http://127.0.0.1:${(closed.address() as net.AddressInfo).port}/`;
		await new Promise((resolve) => closed.close(resolve));

		certificates = {
			a: serverCertificate(ca, { domain: 'a.localhost', serial: 0x0a, ocspUrl: responderUrl }),
			b: serverCertificate(ca, { domain: 'b.localhost', serial: 0x0b, ocspUrl: responderUrl }),
			aUnreachable: serverCertificate(ca, { domain: 'a.localhost', serial: 0x1a, ocspUrl: unreachableUrl }),
			bUnreachable: serverCertificate(ca, { domain: 'b.localhost', serial: 0x1b, ocspUrl: unreachableUrl }),
		};
	});

	afterAll(async () => {
		await new Promise((resolve) => responder.close(resolve));
	});

	const loopbackResolver: XmppDnsResolver = async (domain) => {
		const port = ports.get(domain);
		if (!port) {
			throw new Error(`No test route for domain ${domain}`);
		}
		return [{ host: '127.0.0.1', port }];
	};

	const startServer = async (domain: string, identity: Party, options: Partial<XMPPServerConfig> & { crl?: string } = {}) => {
		const { crl, ...config } = options;
		const events = new Emitter<XMPPServerEventMap>();
		const server: TestServer = { manager: undefined as unknown as S2SManager, received: [], rejections: [], established: [] };
		events.on('tls.peerRejected', (rejection) => server.rejections.push(rejection));
		events.on('connection.established', (e) => server.established.push(`${e.direction}:${e.domain}:${e.authMethod}`));

		server.manager = new S2SManager({
			config: resolveConfig({
				domain,
				port: 0,
				bindAddress: '127.0.0.1',
				tls: { cert: identity.cert, key: identity.key, ca: ca.cert, ...(crl && { crl }) },
				dialbackSecret: `secret-of-${domain}`,
				connectTimeoutMs: 5000,
				tlsProfile: 'fmn-spiral-6',
				logger: silentLogger,
				...config,
			}),
			logger: silentLogger,
			resolver: loopbackResolver,
			// The in-process responder can stall for seconds while the other suites load the machine
			ocspChecker: new OcspChecker({ timeoutMs: 10_000 }),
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
		statuses.clear();
		asked.length = 0;
	});

	const sendAtoB = (a: TestServer, id: string) =>
		a.manager.sendStanza(xml('message', { from: 'alice@a.localhost', to: 'bob@b.localhost', type: 'chat', id }, xml('body', {}, id)));

	it('asks the responder about the peer in both directions, and delivers when both certificates are good (R7, R10)', async () => {
		statuses.set('0a', 'good').set('0b', 'good');
		const a = await startServer('a.localhost', certificates.a);
		const b = await startServer('b.localhost', certificates.b);

		await sendAtoB(a, 'o1');

		await waitFor(() => b.received.find((el) => el.attrs.id === 'o1'));
		expect(b.established).toEqual(['inbound:a.localhost:sasl-external']);
		expect(new Set(asked)).toEqual(new Set(['0a', '0b']));
		expect([...a.rejections, ...b.rejections]).toEqual([]);
	});

	it('refuses an outbound link to a peer whose certificate was revoked, and reports it (R10, R4)', async () => {
		statuses.set('0a', 'good').set('0b', 'revoked');
		const a = await startServer('a.localhost', certificates.a);
		await startServer('b.localhost', certificates.b);

		sendAtoB(a, 'o2').catch(() => undefined);

		const rejection = await waitFor(() => a.rejections[0]);
		expect(rejection).toMatchObject({
			domain: 'b.localhost',
			direction: 'outbound',
			reason: 'untrusted-certificate',
			detail: 'CERT_REVOKED',
		});
	});

	it('refuses, on the receiving side, a dialback from a peer whose certificate was revoked, and reports it (R10, R4)', async () => {
		statuses.set('0a', 'revoked').set('0b', 'good');
		const a = await startServer('a.localhost', certificates.a);
		const b = await startServer('b.localhost', certificates.b);

		sendAtoB(a, 'o3').catch(() => undefined);

		const rejection = await waitFor(() => b.rejections[0]);
		expect(rejection).toMatchObject({
			domain: 'a.localhost',
			direction: 'inbound',
			reason: 'untrusted-certificate',
			detail: 'CERT_REVOKED',
		});
		expect(b.received.some((el) => el.attrs.id === 'o3')).toBe(false);
		expect(b.established).toEqual([]);
	});

	it('refuses a peer when its responder cannot be reached and no revocation list is configured (R10)', async () => {
		statuses.set('0a', 'good');
		const a = await startServer('a.localhost', certificates.a);
		await startServer('b.localhost', certificates.bUnreachable);

		sendAtoB(a, 'o4').catch(() => undefined);

		const rejection = await waitFor(() => a.rejections[0]);
		expect(rejection).toMatchObject({
			domain: 'b.localhost',
			direction: 'outbound',
			reason: 'untrusted-certificate',
			detail: 'REVOCATION_UNKNOWN',
		});
	});

	it('lets the revocation list decide when the responder cannot be reached (R10, R3)', async () => {
		const crl = revocationList(ca);
		const a = await startServer('a.localhost', certificates.aUnreachable, { crl });
		const b = await startServer('b.localhost', certificates.bUnreachable, { crl });

		await sendAtoB(a, 'o5');

		await waitFor(() => b.received.find((el) => el.attrs.id === 'o5'));
		expect([...a.rejections, ...b.rejections]).toEqual([]);
	});

	it('still refuses a certificate the revocation list revokes, whatever OCSP says (R10, R3)', async () => {
		statuses.set('0a', 'good').set('0b', 'good');
		const a = await startServer('a.localhost', certificates.a, { crl: revocationList(ca, [0x0b]) });
		await startServer('b.localhost', certificates.b);

		sendAtoB(a, 'o6').catch(() => undefined);

		const rejection = await waitFor(() => a.rejections[0]);
		expect(rejection).toMatchObject({ domain: 'b.localhost', reason: 'untrusted-certificate', detail: 'CERT_REVOKED' });
	});

	it('asks no responder when OCSP is turned off (R11)', async () => {
		const a = await startServer('a.localhost', certificates.aUnreachable, { ocsp: false });
		const b = await startServer('b.localhost', certificates.bUnreachable, { ocsp: false });

		await sendAtoB(a, 'o7');

		await waitFor(() => b.received.find((el) => el.attrs.id === 'o7'));
		expect(asked).toEqual([]);
		expect([...a.rejections, ...b.rejections]).toEqual([]);
	});

	it('keeps the response a TLS server staples to its certificate (R9)', async () => {
		const stapled = Buffer.from('stapled response');
		const server = tls.createServer({ cert: certificates.b.cert, key: certificates.b.key });
		server.on('OCSPRequest', (_cert: Buffer, _issuer: Buffer, done: (err: Error | null, response?: Buffer) => void) => done(null, stapled));
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

		try {
			const socket = net.connect((server.address() as net.AddressInfo).port, '127.0.0.1');
			await new Promise((resolve) => socket.once('connect', resolve));
			const stream = new XmppStream(socket, { logger: silentLogger });

			await stream.upgradeToTls({ isServer: false, servername: 'b.localhost', ca: ca.cert, requestOCSP: true });
			expect(stream.stapledOcspResponse).toEqual(stapled);
			stream.destroy();
		} finally {
			await sleep(10);
			await new Promise((resolve) => server.close(resolve));
		}
	});
});
