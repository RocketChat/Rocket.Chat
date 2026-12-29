import { Emitter } from '@rocket.chat/emitter';

import { resolveConfig } from '../config.js';
import { ConnectionFailedError, QueueOverflowError } from '../errors.js';
import type { XMPPServerEventMap } from '../events.js';
import type { Logger } from '../logger.js';
import { OutboundSession } from '../stream/OutboundSession.js';
import { xml } from '../xml/build.js';
import { S2SManager } from './S2SManager.js';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const message = (n: number) => xml('message', { from: 'alice@a.localhost', to: 'bob@b.localhost', id: `m${n}` }, xml('body', {}, `${n}`));

describe('S2SManager', () => {
	let manager: S2SManager;

	beforeEach(() => {
		manager = new S2SManager({
			config: resolveConfig({ domain: 'a.localhost', requireTls: false, outboundQueueLimit: 2, logger: silentLogger }),
			logger: silentLogger,
			// Never resolves, so the route stays connecting and every send is queued
			resolver: () => new Promise(() => undefined),
			events: new Emitter<XMPPServerEventMap>(),
			onStanza: () => undefined,
		});
	});

	afterEach(async () => {
		await manager.stopAll();
	});

	it('queues up to 2000 stanzas per domain unless configured otherwise (R10)', () => {
		expect(resolveConfig({ domain: 'a.localhost', requireTls: false, logger: silentLogger }).outboundQueueLimit).toBe(2000);
	});

	it('rejects a send beyond the queue limit and keeps the stanzas already queued (R10)', async () => {
		const settled: string[] = [];
		const queued = [1, 2].map((n) =>
			manager.sendStanza(message(n)).then(
				() => settled.push(`m${n} sent`),
				() => settled.push(`m${n} rejected`),
			),
		);

		const overflow = manager.sendStanza(message(3)).catch((error: unknown) => error);
		await new Promise((resolve) => setImmediate(resolve));

		expect(settled).toEqual([]);
		await expect(overflow).resolves.toBeInstanceOf(QueueOverflowError);

		await manager.stopAll();
		await Promise.all(queued);
	});
});

describe('S2SManager reconnection', () => {
	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('gives up after three failed connection attempts, rejecting the queue (R16)', async () => {
		jest.spyOn(Math, 'random').mockReturnValue(0);
		let attempts = 0;
		const events = new Emitter<XMPPServerEventMap>();
		const failed: XMPPServerEventMap['connection.failed'][] = [];
		events.on('connection.failed', (event) => failed.push(event));
		const manager = new S2SManager({
			config: resolveConfig({ domain: 'a.localhost', port: 0, bindAddress: '127.0.0.1', requireTls: false, logger: silentLogger }),
			logger: silentLogger,
			resolver: async () => {
				attempts += 1;
				throw new Error('unreachable');
			},
			events,
			onStanza: () => undefined,
		});

		await manager.startListener();

		try {
			const rejection = await manager.sendStanza(message(1)).catch((error: unknown) => error);
			expect(rejection).toBeInstanceOf(ConnectionFailedError);
			expect((rejection as Error).cause).toEqual(new Error('unreachable'));
		} finally {
			await manager.stopAll();
		}

		expect(attempts).toBe(3);
		expect(failed.map((event) => event.attempts)).toEqual([3]);
	});

	it('closes the stream of a connection that completes after the stop (R18)', async () => {
		let completeConnect: () => void = () => undefined;
		jest.spyOn(OutboundSession.prototype, 'connect').mockImplementation(
			() =>
				new Promise<void>((resolve) => {
					completeConnect = resolve;
				}),
		);
		const close = jest.spyOn(OutboundSession.prototype, 'close').mockResolvedValue(undefined);
		const events = new Emitter<XMPPServerEventMap>();
		const established: XMPPServerEventMap['connection.established'][] = [];
		events.on('connection.established', (event) => established.push(event));
		const manager = new S2SManager({
			config: resolveConfig({ domain: 'a.localhost', port: 0, bindAddress: '127.0.0.1', requireTls: false, logger: silentLogger }),
			logger: silentLogger,
			resolver: async () => [],
			events,
			onStanza: () => undefined,
		});

		await manager.startListener();
		const send = manager.sendStanza(message(1)).catch((error: unknown) => error);
		await manager.stopAll();
		completeConnect();
		await new Promise((resolve) => setImmediate(resolve));

		await expect(send).resolves.toBeInstanceOf(ConnectionFailedError);
		expect(close).toHaveBeenCalledTimes(1);
		expect(established).toEqual([]);
		expect(manager.getConnectionStatus('b.localhost')).toBe('disconnected');
	});
});
