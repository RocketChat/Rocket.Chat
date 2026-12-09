import http from 'node:http';
import type { AddressInfo, Socket } from 'node:net';
import { after, before, describe, it } from 'node:test';

import { expect } from 'chai';

import { closeIdleSocketsQuickly } from './socketTimeouts';

describe('closeIdleSocketsQuickly', () => {
	const timeoutWhileAnswering: number[] = [];
	let serverSocket: Socket | undefined;
	let server: http.Server;
	let port: number;

	before(async () => {
		// answers on the next turn, as the routes do, since the timeouts are set after this listener runs
		server = http.createServer((req, res) =>
			setImmediate(() => {
				timeoutWhileAnswering.push(req.socket.timeout ?? -1);
				res.end('ok');
			}),
		);
		closeIdleSocketsQuickly(server);
		// otherwise Node replaces the timeout of an idle keep-alive socket with its own once the answer is sent
		server.keepAliveTimeout = 0;
		server.on('connection', (socket) => {
			serverSocket = socket;
		});
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		port = (server.address() as AddressInfo).port;
	});

	after(() => server.close());

	const get = (agent: http.Agent) =>
		new Promise<void>((resolve, reject) => {
			http
				.get({ host: '127.0.0.1', port, path: '/', agent }, (res) => {
					res.resume();
					res.on('end', resolve);
				})
				.on('error', reject);
		});

	it('gives a socket 5 seconds without data before any request', () => {
		expect(server.timeout).to.equal(5_000);
	});

	it('gives a socket 2 minutes while its request is answered, and 5 seconds again once the answer is sent', async () => {
		const agent = new http.Agent({ keepAlive: true });
		await get(agent);
		expect(timeoutWhileAnswering).to.deep.equal([120_000]);
		expect(serverSocket?.timeout).to.equal(5_000);

		// the same keep-alive socket gets the longer timeout again for its next request
		await get(agent);
		expect(timeoutWhileAnswering).to.deep.equal([120_000, 120_000]);
		expect(serverSocket?.timeout).to.equal(5_000);
		agent.destroy();
	});
});
