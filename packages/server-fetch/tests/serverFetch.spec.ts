import http from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import type { Readable } from 'node:stream';

import { Headers } from 'node-fetch';

import { serverFetch } from '../src';
import { nslookup } from '../src/helpers';

jest.mock('../src/helpers', () => ({
	...jest.requireActual('../src/helpers'),
	nslookup: jest.fn(),
}));

const nslookupMock = jest.mocked(nslookup);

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

	it('does not send an IP address as the TLS server name', async () => {
		const agentSpy = jest.spyOn(https, 'Agent');
		const port = (await listen((_req, res) => res.end('ok'))).split(':').pop();

		await expect(serverFetch(`https://127.0.0.1:${port}`, { allowList: ['127.0.0.1'] })).rejects.not.toThrow(/IP address/);

		expect(agentSpy).toHaveBeenCalledWith(expect.not.objectContaining({ servername: expect.anything() }));
		agentSpy.mockRestore();
	});
});

describe('serverFetch request header normalization', () => {
	it('preserves URL-encoded bodies with uppercase content-type headers', async () => {
		const url = await listen((req, res) => {
			let body = '';
			req.on('data', (chunk) => {
				body += chunk.toString();
			});
			req.on('end', () => {
				res.end(
					JSON.stringify({
						body,
						contentType: req.headers['content-type'],
					}),
				);
			});
		});

		const response = await serverFetch(url, {
			method: 'POST',
			headers: {
				'CONTENT-TYPE': 'application/x-www-form-urlencoded',
			},
			body: new URLSearchParams({ name: 'test' }),
			ignoreSsrfValidation: true,
		});

		await expect(response.json()).resolves.toEqual({
			body: 'name=test',
			contentType: 'application/x-www-form-urlencoded',
		});
	});

	it('preserves custom headers when sending JSON objects', async () => {
		const url = await listen((req, res) => {
			let body = '';
			req.on('data', (chunk) => {
				body += chunk.toString();
			});
			req.on('end', () => {
				res.end(
					JSON.stringify({
						body,
						customHeader: req.headers['x-custom-header'],
						contentType: req.headers['content-type'],
					}),
				);
			});
		});

		const response = await serverFetch(url, {
			method: 'POST',
			headers: new Headers({
				'X-Custom-Header': 'test',
			}),
			body: { name: 'test' },
			ignoreSsrfValidation: true,
		});

		await expect(response.json()).resolves.toEqual({
			body: '{"name":"test"}',
			customHeader: 'test',
			contentType: 'application/json',
		});
	});
});

describe('serverFetch validated Host header', () => {
	it('preserves the validated destination hostname for JSON requests', async () => {
		const localUrl = await listen((req, res) => {
			res.end(req.headers.host);
		});

		const target = new URL(localUrl);
		target.hostname = 'example.test';

		nslookupMock.mockResolvedValue('127.0.0.1');

		try {
			const response = await serverFetch(target.toString(), {
				method: 'POST',
				headers: { Host: 'custom.test' },
				body: { name: 'test' },
				ignoreSsrfValidation: false,
				allowList: ['example.test'],
			});

			await expect(response.text()).resolves.toBe(target.host);
		} finally {
			nslookupMock.mockReset();
		}
	});
});

describe('serverFetch redirect credential protection', () => {
	it('does not forward credentials across origins', async () => {
		const target = await listen((req, res) => {
			res.end(
				JSON.stringify({
					authorization: req.headers.authorization ?? null,
					cookie: req.headers.cookie ?? null,
				}),
			);
		});

		const source = await listen((_req, res) => {
			res.writeHead(307, { location: target });
			res.end();
		});

		const response = await serverFetch(source, {
			method: 'POST',
			headers: new Headers({
				Authorization: 'Bearer test-token',
				Cookie: 'session=test',
			}),
			body: { name: 'test' },
			ignoreSsrfValidation: true,
		});

		await expect(response.json()).resolves.toEqual({
			authorization: null,
			cookie: null,
		});
	});
});

describe('serverFetch same-origin redirects', () => {
	it('preserves credentials across same-origin redirects', async () => {
		const url = await listen((req, res) => {
			if (req.url === '/') {
				res.writeHead(307, { location: '/target' });
				res.end();
				return;
			}

			res.end(
				JSON.stringify({
					authorization: req.headers.authorization,
					cookie: req.headers.cookie,
				}),
			);
		});

		const response = await serverFetch(url, {
			method: 'POST',
			headers: new Headers({
				Authorization: 'Bearer test-token',
				Cookie: 'session=test',
			}),
			body: { name: 'test' },
			ignoreSsrfValidation: true,
		});

		await expect(response.json()).resolves.toEqual({
			authorization: 'Bearer test-token',
			cookie: 'session=test',
		});
	});
});

describe('serverFetch redirect credential compatibility', () => {
	it('does not restore credentials after returning to the original origin', async () => {
		let source = '';

		const intermediate = await listen((_req, res) => {
			res.writeHead(307, { location: `${source}/final` });
			res.end();
		});

		source = await listen((req, res) => {
			if (req.url === '/') {
				res.writeHead(307, { location: intermediate });
				res.end();
				return;
			}

			res.end(
				JSON.stringify({
					authorization: req.headers.authorization ?? null,
					cookie: req.headers.cookie ?? null,
				}),
			);
		});

		const response = await serverFetch(source, {
			method: 'POST',
			headers: new Headers({
				Authorization: 'Bearer test-token',
				Cookie: 'session=test',
			}),
			body: { name: 'test' },
			ignoreSsrfValidation: true,
		});

		await expect(response.json()).resolves.toEqual({
			authorization: null,
			cookie: null,
		});
	});

	it('removes cross-origin credentials with SSRF validation enabled', async () => {
		const target = new URL(
			await listen((req, res) => {
				res.end(
					JSON.stringify({
						authorization: req.headers.authorization ?? null,
						cookie: req.headers.cookie ?? null,
					}),
				);
			}),
		);

		target.hostname = 'target.example.test';

		const source = new URL(
			await listen((_req, res) => {
				res.writeHead(307, { location: target.toString() });
				res.end();
			}),
		);

		source.hostname = 'source.example.test';

		nslookupMock.mockResolvedValue('127.0.0.1');

		try {
			const response = await serverFetch(source.toString(), {
				method: 'POST',
				headers: new Headers({
					Authorization: 'Bearer test-token',
					Cookie: 'session=test',
				}),
				body: { name: 'test' },
				ignoreSsrfValidation: false,
				allowList: ['source.example.test', 'target.example.test'],
			});

			await expect(response.json()).resolves.toEqual({
				authorization: null,
				cookie: null,
			});
		} finally {
			nslookupMock.mockReset();
		}
	});
});
