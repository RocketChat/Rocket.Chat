import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import type { Readable } from 'node:stream';

import { serverFetch } from '../src';

const servers: http.Server[] = [];

const listen = (handler: http.RequestListener) =>
	new Promise<string>((resolve) => {
		const server = http.createServer(handler);
		servers.push(server);
		server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`));
	});

const listenEndless = async (status: number, headers: http.OutgoingHttpHeaders = {}) => {
	const connectionClosed = Promise.withResolvers<void>();
	const url = await listen((req, res) => {
		req.socket.once('close', () => connectionClosed.resolve());
		res.writeHead(status, headers);
		const chunk = 'x'.repeat(64 * 1024);
		const write = () => {
			while (res.write(chunk));
		};
		res.on('drain', write);
		write();
	});
	return { url, connectionClosed: connectionClosed.promise };
};

afterEach(async () => {
	await Promise.all(
		servers.splice(0).map((server) => {
			server.closeAllConnections();
			return new Promise((resolve) => server.close(resolve));
		}),
	);
});

describe('serverFetch', () => {
	it('closes the connection when the response body is destroyed', async () => {
		const { url, connectionClosed } = await listenEndless(404);

		const response = await serverFetch(url, { ignoreSsrfValidation: true });
		(response.body as Readable).destroy();

		await expect(connectionClosed).resolves.toBeUndefined();
	});

	it('closes the connection of a redirect response it follows', async () => {
		const target = await listen((_req, res) => res.end('ok'));
		const { url, connectionClosed } = await listenEndless(302, { location: target });

		const response = await serverFetch(url, { ignoreSsrfValidation: true });

		await expect(response.text()).resolves.toBe('ok');
		await expect(connectionClosed).resolves.toBeUndefined();
	});

	it('closes the connection of a redirect response it cannot follow', async () => {
		const { url, connectionClosed } = await listenEndless(302);

		await expect(serverFetch(url, { ignoreSsrfValidation: true })).rejects.toThrow('redirect-response-location-header-missing');
		await expect(connectionClosed).resolves.toBeUndefined();
	});

	it('does not send credentials to another host it is redirected to', async () => {
		const received: http.IncomingHttpHeaders[] = [];
		const target = await listen((req, res) => {
			received.push(req.headers);
			res.end('ok');
		});
		const url = await listen((_req, res) => res.writeHead(302, { location: target.replace('127.0.0.1', 'localhost') }).end());

		await serverFetch(url, {
			ignoreSsrfValidation: true,
			headers: { 'Authorization': 'Bearer token', 'cookie': 'a=b', 'X-Custom': 'kept' },
		});

		expect(received).toEqual([expect.objectContaining({ 'x-custom': 'kept' })]);
		expect(received[0]).not.toHaveProperty('authorization');
		expect(received[0]).not.toHaveProperty('cookie');
	});

	it('keeps credentials when redirected on the same host', async () => {
		const received: http.IncomingHttpHeaders[] = [];
		const url = await listen((req, res) => {
			if (req.url === '/') {
				res.writeHead(302, { location: '/moved' }).end();
				return;
			}
			received.push(req.headers);
			res.end('ok');
		});

		await serverFetch(url, { ignoreSsrfValidation: true, headers: { Authorization: 'Bearer token' } });

		expect(received).toEqual([expect.objectContaining({ authorization: 'Bearer token' })]);
	});

	it('does not send an IP address as the TLS server name', async () => {
		const agentSpy = jest.spyOn(https, 'Agent');
		const port = (await listen((_req, res) => res.end('ok'))).split(':').pop();

		await expect(serverFetch(`https://127.0.0.1:${port}`, { allowList: ['127.0.0.1'] })).rejects.not.toThrow(/IP address/);

		expect(agentSpy).toHaveBeenCalledWith(expect.not.objectContaining({ servername: expect.anything() }));
		agentSpy.mockRestore();
	});
});
