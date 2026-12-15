import net from 'node:net';

import { Emitter } from '@rocket.chat/emitter';

import { resolveConfig } from '../../src/config';
import type { XMPPServerEventMap } from '../../src/events';
import { CAPS_NODE } from '../../src/iq/caps';
import { buildServerCaps } from '../../src/iq/disco';
import type { Logger } from '../../src/logger';
import { S2SManager } from '../../src/s2s/S2SManager';

jest.setTimeout(30000);

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

/** The stream features the server sends a peer that opens a stream to `to`. */
async function featuresFor(port: number, to: string): Promise<string> {
	const socket = net.connect(port, '127.0.0.1');
	socket.setEncoding('utf8');
	let received = '';
	socket.on('data', (chunk: string) => {
		received += chunk;
	});
	await new Promise<void>((resolve, reject) => socket.once('connect', resolve).once('error', reject));
	socket.write(
		`<?xml version='1.0'?><stream:stream xmlns='jabber:server' xmlns:stream='http://etherx.jabber.org/streams' xmlns:db='jabber:server:dialback' from='peer.localhost' to='${to}' version='1.0'>`,
	);
	const deadline = Date.now() + 10_000;
	while (!/<\/stream:features>/.test(received)) {
		if (Date.now() > deadline) {
			throw new Error(`No stream features; received: ${received}`);
		}
		await new Promise((resolve) => setTimeout(resolve, 20));
	}
	socket.destroy();
	return received.slice(received.indexOf('<stream:features'));
}

describe('Entity capabilities in stream features (fmn-spiral-6 info-handlers R6)', () => {
	const config = resolveConfig({ domain: 'b.localhost', port: 0, bindAddress: '127.0.0.1', requireTls: false, logger: silentLogger });
	const manager = new S2SManager({
		config,
		logger: silentLogger,
		resolver: async () => [],
		events: new Emitter<XMPPServerEventMap>(),
		onStanza: () => undefined,
	});

	beforeAll(() => manager.startListener());

	afterAll(() => manager.stopAll());

	it('advertises the server domain capabilities to a peer that opens a stream to the domain', async () => {
		const features = await featuresFor(manager.listeningPort as number, 'b.localhost');
		const { ver } = buildServerCaps(config).attrs;
		expect(features).toMatch(/<c [^>]*xmlns=["']http:\/\/jabber\.org\/protocol\/caps["']/);
		expect(features).toContain(`node="${CAPS_NODE}"`);
		expect(features).toContain(`ver="${ver}"`);
	});

	it('advertises no capabilities on a stream to the MUC domain, which the domain capabilities do not describe', async () => {
		const features = await featuresFor(manager.listeningPort as number, 'conference.b.localhost');
		expect(features).not.toContain('http://jabber.org/protocol/caps');
	});
});
