import { once } from 'node:events';
import { Agent, request as httpRequest } from 'node:http';
import type { IncomingHttpHeaders, IncomingMessage, Server, ServerResponse } from 'node:http';
import { connect } from 'node:net';
import type { AddressInfo } from 'node:net';

import { mountNodeHandler } from './mountNodeHandler.js';
import { RESPONSE_ALREADY_SENT, createNodeServer, createRootApp } from '../server.js';
import type { RootApp, RootMiddleware } from '../server.js';

type Handler = Parameters<typeof mountNodeHandler>[1];
type MountOptions = Parameters<typeof mountNodeHandler>[2];

type Reply = { status: number; statusMessage: string; headers: IncomingHttpHeaders; text: string };

const echoUrl: Handler = (req: IncomingMessage & { originalUrl?: string }, res) => {
	res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ url: req.url, originalUrl: req.originalUrl }));
};

const servers: Server[] = [];

afterEach(() => {
	servers.splice(0).forEach((server) => server.close());
});

const createServer = (
	mounts: [Handler, MountOptions][],
	{ before, fallbackDelay = 0 }: { before?: RootMiddleware; fallbackDelay?: number } = {},
): { server: Server; fallbackCalls: () => number } => {
	const app: RootApp = createRootApp();
	if (before) {
		app.use(before);
	}
	mounts.forEach(([handler, options]) => mountNodeHandler(app, handler, options));

	let calls = 0;
	app.notFound((c) => {
		calls++;
		const { incoming, outgoing } = c.env;
		setTimeout(() => {
			outgoing.writeHead(404, { 'content-type': 'application/json' });
			outgoing.end(JSON.stringify({ fallback: incoming.url }));
		}, fallbackDelay);
		return RESPONSE_ALREADY_SENT;
	});

	const server = createNodeServer(app).listen(0, HOST);
	servers.push(server);
	return { server, fallbackCalls: () => calls };
};

const serve = (handler: Handler, options: MountOptions) => createServer([[handler, options]]).server;

const HOST = '127.0.0.1';

const portOf = async (server: Server): Promise<number> => {
	if (!server.listening) {
		await once(server, 'listening');
	}
	return (server.address() as AddressInfo).port;
};

const send = async (
	server: Server,
	path: string,
	{ method = 'GET', headers = {}, body, agent }: { method?: string; headers?: Record<string, string>; body?: Buffer; agent?: Agent } = {},
): Promise<Reply> => {
	const port = await portOf(server);
	return new Promise((resolve, reject) => {
		const req = httpRequest({ host: HOST, port, path, method, headers, agent }, (res) => {
			let text = '';
			res.setEncoding('utf8');
			res.on('data', (chunk) => {
				text += chunk;
			});
			res.on('end', () => resolve({ status: res.statusCode ?? 0, statusMessage: res.statusMessage ?? '', headers: res.headers, text }));
			res.on('error', reject);
		});
		req.on('error', reject);
		req.end(body);
	});
};

const sendRaw = async (server: Server, requestLine: string): Promise<string> => {
	const port = await portOf(server);
	return new Promise((resolve, reject) => {
		const socket = connect(port, HOST);
		let data = '';
		socket.setEncoding('utf8');
		socket.on('data', (chunk) => {
			data += chunk;
		});
		socket.on('end', () => resolve(data));
		socket.on('error', reject);
		socket.write(`${requestLine} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n`);
	});
};

const json = (reply: Reply) => JSON.parse(reply.text);

const setNodeEnv = (value: string | undefined) => {
	if (value === undefined) {
		delete process.env.NODE_ENV;
	} else {
		process.env.NODE_ENV = value;
	}
};

const withNodeEnv = async (value: string | undefined, run: () => Promise<void>) => {
	const previous = process.env.NODE_ENV;
	setNodeEnv(value);
	try {
		await run();
	} finally {
		setNodeEnv(previous);
	}
};

describe('mountNodeHandler', () => {
	describe('a handler mounted at a path', () => {
		describe.each(['/avatar/room/', '/avatar/room'])('given as %s', (path) => {
			it.each([
				['/avatar/room/abc?x=1', '/abc?x=1'],
				['/avatar/room', '/'],
				['/avatar/room/', '/'],
				['/avatar/room?x=1', '/?x=1'],
				['/avatar/room//x', '//x'],
				['/avatar/room/a%2Fb', '/a%2Fb'],
				['/avatar/room/./x', '/./x'],
			])('sees %s as %s', async (url, expected) => {
				const reply = await send(serve(echoUrl, { prefix: '', path }), url);

				expect(json(reply)).toEqual({ url: expected, originalUrl: url });
			});
		});

		it('serves the paths under an upload store path', async () => {
			const reply = await send(serve(echoUrl, { prefix: '', path: '/file-upload/' }), '/file-upload/id/name.png?download');

			expect(json(reply).url).toBe('/id/name.png?download');
		});

		it.each(['/AVATAR/ROOM/abc', '/AVATAR/ROOM/../../avatar/room/abc'])(
			'leaves %s, under the mount path in another case, to the routes after it',
			async (url) => {
				const reply = await send(serve(echoUrl, { prefix: '', path: '/avatar/room/' }), url);

				expect(json(reply)).toEqual({ fallback: url });
			},
		);

		it.each(['/avatar/roomx/../room/abc', '/x/../avatar/room/abc', '/%61vatar/room/abc'])(
			'leaves %s, whose path without a prefix is not under the mount path, to the routes after it',
			async (url) => {
				const reply = await send(serve(echoUrl, { prefix: '', path: '/avatar/room/' }), url);

				expect(json(reply)).toEqual({ fallback: url });
			},
		);
	});

	describe('under a prefix', () => {
		it.each([
			['/step6/avatar/room/abc?x=1', '/abc?x=1'],
			['/step6/avatar/./room/abc', '/abc'],
			['/step6/x/../avatar/room/abc?y=%20', '/abc?y=%20'],
		])('sees %s as %s', async (url, expected) => {
			const reply = await send(serve(echoUrl, { prefix: '/step6', path: '/avatar/room/' }), url);

			expect(json(reply)).toEqual({ url: expected, originalUrl: url });
		});

		it.each(['/avatar/room/abc', '/step6x/avatar/room/abc', '/STEP6/avatar/room/abc', '/st%65p6/avatar/room/abc'])(
			'leaves %s, which is outside the prefix, to the routes after it',
			async (url) => {
				const reply = await send(serve(echoUrl, { prefix: '/step6', path: '/avatar/room/' }), url);

				expect(json(reply)).toEqual({ fallback: url });
			},
		);

		it.each(['/step6//avatar/room/abc', '/step6/%61vatar/room/abc'])(
			'leaves %s, which is inside the prefix but not under the mount path, to the routes after it',
			async (url) => {
				const reply = await send(serve(echoUrl, { prefix: '/step6', path: '/avatar/room/' }), url);

				expect(json(reply)).toEqual({ fallback: url });
			},
		);

		it.each([
			['/my%20app', '/my%20app/avatar/room/abc?x=1'],
			['/%C3%A9t%C3%A9', '/%C3%A9t%C3%A9/avatar/room/abc?x=1'],
		])('serves under the percent-encoded prefix %s', async (prefix, url) => {
			const reply = await send(serve(echoUrl, { prefix, path: '/avatar/room/' }), url);

			expect(json(reply)).toEqual({ url: '/abc?x=1', originalUrl: url });
		});

		it.each([
			['/step6/', '/step6/avatar/x'],
			['/', '/avatar/x'],
		])('serves under the prefix %s as if it had no trailing slash', async (prefix, url) => {
			const reply = await send(serve(echoUrl, { prefix, path: '/avatar' }), url);

			expect(json(reply)).toEqual({ url: '/x', originalUrl: url });
		});

		it('leaves an absolute-form request to the routes after it', async () => {
			const reply = await sendRaw(
				serve(echoUrl, { prefix: '/step6', path: '/avatar/room/' }),
				'GET http://evil.example/step6/avatar/room/abc',
			);

			expect(reply).toContain('{"fallback":"http://evil.example/step6/avatar/room/abc"}');
		});
	});

	describe('an app that declares its own paths', () => {
		it.each([
			['/oauth/userinfo?a=1', '/oauth/userinfo?a=1'],
			['/step6/oauth/userinfo?a=1', '/oauth/userinfo?a=1'],
		])('sees %s as %s', async (url, expected) => {
			const prefix = url.startsWith('/step6') ? '/step6' : '';
			const reply = await send(serve(echoUrl, { prefix, paths: ['/oauth'] }), url);

			expect(json(reply)).toEqual({ url: expected, originalUrl: url });
		});

		it('serves every path it is given and nothing else', async () => {
			const server = serve(echoUrl, { prefix: '', paths: ['/requestSeats', '/links/manage-subscription/'] });

			expect(json(await send(server, '/requestSeats')).url).toBe('/requestSeats');
			expect(json(await send(server, '/links/manage-subscription/x')).url).toBe('/links/manage-subscription/x');
			expect(json(await send(server, '/other'))).toEqual({ fallback: '/other' });
		});

		it('refuses paths that overlap', () => {
			expect(() => mountNodeHandler(createRootApp(), echoUrl, { prefix: '', paths: ['/oauth', '/oauth/x'] })).toThrow();
			expect(() => mountNodeHandler(createRootApp(), echoUrl, { prefix: '', paths: ['/oauth/', '/oauth'] })).toThrow();
		});

		it('refuses to be mounted without a path', () => {
			expect(() => mountNodeHandler(createRootApp(), echoUrl, { prefix: '/step6', paths: ['/'] })).toThrow();
			expect(() => mountNodeHandler(createRootApp(), echoUrl, { prefix: '', paths: [] })).toThrow();
			expect(() => mountNodeHandler(createRootApp(), echoUrl, { prefix: '', path: '/' })).toThrow();
		});

		it('refuses paths without a leading slash', () => {
			expect(() => mountNodeHandler(createRootApp(), echoUrl, { prefix: '', path: 'avatar' })).toThrow();
			expect(() => mountNodeHandler(createRootApp(), echoUrl, { prefix: '/step6', paths: ['/requestSeats', 'oauth'] })).toThrow();
		});
	});

	describe('the original URL', () => {
		it('keeps an original URL set before the handler', async () => {
			const { server } = createServer([[echoUrl, { prefix: '', path: '/avatar' }]], {
				before: async (c, next) => {
					(c.env.incoming as IncomingMessage & { originalUrl?: string }).originalUrl = '/earlier';
					return next();
				},
			});

			expect(json(await send(server, '/avatar/x')).originalUrl).toBe('/earlier');
		});
	});

	describe('handing on', () => {
		it.each([
			['next()', (next: (err?: unknown) => void) => next()],
			["next('route')", (next: (err?: unknown) => void) => next('route')],
			["next('router')", (next: (err?: unknown) => void) => next('router')],
		])('gives the routes after it the original URL on %s', async (_name, handOn) => {
			const reply = await send(
				serve((_req, _res, next) => handOn(next), { prefix: '/step6', path: '/avatar' }),
				'/step6/avatar/x?y=1',
			);

			expect(reply.status).toBe(404);
			expect(json(reply)).toEqual({ fallback: '/step6/avatar/x?y=1' });
		});

		it('hands on when an async handler calls next', async () => {
			const reply = await send(
				serve(
					async (_req, _res, next) => {
						await Promise.resolve();
						next();
					},
					{ prefix: '', path: '/avatar' },
				),
				'/avatar/x',
			);

			expect(json(reply)).toEqual({ fallback: '/avatar/x' });
		});

		it('hands on once when next is called twice', async () => {
			const { server, fallbackCalls } = createServer([
				[
					(_req, _res, next) => {
						next();
						next();
					},
					{ prefix: '', path: '/avatar' },
				],
			]);

			expect(json(await send(server, '/avatar/x'))).toEqual({ fallback: '/avatar/x' });
			expect(fallbackCalls()).toBe(1);
		});

		it('does not hand on a request it has answered', async () => {
			const { server, fallbackCalls } = createServer([
				[
					(_req, res, next) => {
						res.end('answered');
						next();
					},
					{ prefix: '', path: '/avatar' },
				],
			]);

			expect((await send(server, '/avatar/x')).text).toBe('answered');
			expect(fallbackCalls()).toBe(0);
		});

		it('leaves the response to the routes after it when the handler fails after handing on', async () => {
			const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
			try {
				await withNodeEnv('development', async () => {
					const { server } = createServer(
						[
							[
								(_req, _res, next) => {
									next();
									setTimeout(() => next(new Error('late')), 10);
								},
								{ prefix: '', path: '/avatar' },
							],
						],
						{ fallbackDelay: 50 },
					);

					const reply = await send(server, '/avatar/x');

					expect(reply.status).toBe(404);
					expect(consoleError).toHaveBeenCalled();
				});
			} finally {
				consoleError.mockRestore();
			}
		});

		it('stops waiting for a handler whose client went away', async () => {
			let finished: () => void = () => undefined;
			const settled = new Promise<void>((resolve) => {
				finished = resolve;
			});
			const { server } = createServer([[() => undefined, { prefix: '', path: '/avatar' }]], {
				before: async (_c, next) => {
					await next();
					finished();
				},
			});

			const req = httpRequest({ host: HOST, port: await portOf(server), path: '/avatar/x' });
			req.on('error', () => undefined);
			req.end();
			setTimeout(() => req.destroy(), 50);

			await expect(settled).resolves.toBeUndefined();
		});
	});

	describe('errors', () => {
		let consoleError: jest.SpyInstance;

		beforeEach(() => {
			consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
		});

		afterEach(() => {
			consoleError.mockRestore();
		});

		const rejecting =
			(error: unknown): Handler =>
			async () => {
				throw error;
			};

		const fail = (handler: Handler, options: { method?: string; body?: Buffer; headers?: Record<string, string> } = {}) =>
			send(serve(handler, { prefix: '', path: '/avatar' }), '/avatar/x', options);

		it('answers an error page when an async handler rejects', async () => {
			await withNodeEnv('production', async () => {
				const reply = await fail(rejecting(new Error('broken')));

				expect(reply.status).toBe(500);
				expect(reply.headers['content-type']).toBe('text/html; charset=utf-8');
				expect(reply.headers['content-security-policy']).toBe("default-src 'none'");
				expect(reply.headers['x-content-type-options']).toBe('nosniff');
				expect(reply.headers['content-length']).toBe('148');
				expect(reply.text).toBe(
					'<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Error</title>\n</head>\n<body>\n<pre>Internal Server Error</pre>\n</body>\n</html>\n',
				);
				expect(consoleError).toHaveBeenCalled();
			});
		});

		it('answers 500 when the handler throws', async () => {
			const reply = await fail(() => {
				throw new Error('broken');
			});

			expect(reply.status).toBe(500);
		});

		it('answers 500 when the handler passes an error on', async () => {
			expect((await fail((_req, _res, next) => next(new Error('broken')))).status).toBe(500);
		});

		it('answers 500 when a promise rejects without a reason', async () => {
			const reply = await fail(() => Promise.reject(undefined));

			expect(reply.status).toBe(500);
			expect(reply.text).toContain('Rejected promise');
		});

		it('answers with the status and headers of the error', async () => {
			await withNodeEnv('production', async () => {
				const reply = await fail(rejecting(Object.assign(new Error('too large'), { status: 413, headers: { 'x-limit': '1' } })));

				expect(reply.status).toBe(413);
				expect(reply.headers['x-limit']).toBe('1');
				expect(reply.text).toContain('<pre>Payload Too Large</pre>');
			});
		});

		it('answers with the statusCode of the error', async () => {
			expect((await fail(rejecting(Object.assign(new Error('missing'), { statusCode: 404 })))).status).toBe(404);
		});

		it('ignores the headers of an error without a status', async () => {
			const reply = await fail(rejecting(Object.assign(new Error('broken'), { headers: { 'x-limit': '1' } })));

			expect(reply.status).toBe(500);
			expect(reply.headers['x-limit']).toBeUndefined();
		});

		it('keeps an error status the handler already set', async () => {
			const reply = await fail((_req, res: ServerResponse) => {
				res.statusCode = 403;
				throw new Error('denied');
			});

			expect(reply.status).toBe(403);
		});

		it('replaces the status message and the content headers the handler set', async () => {
			const reply = await fail((_req, res: ServerResponse) => {
				res.statusMessage = 'Custom';
				res.setHeader('Content-Encoding', 'gzip');
				res.setHeader('Content-Language', 'en');
				throw new Error('broken');
			});

			expect(reply.statusMessage).toBe('Internal Server Error');
			expect(reply.headers['content-encoding']).toBeUndefined();
			expect(reply.headers['content-language']).toBeUndefined();
		});

		it('shows the escaped stack outside production', async () => {
			await withNodeEnv('development', async () => {
				const error = new Error('<broken>');
				error.stack = 'Error: <broken>\n    at handler';

				expect((await fail(rejecting(error))).text).toContain('<pre>Error: &lt;broken&gt;<br> &nbsp; &nbsp;at handler</pre>');
			});
		});

		it('hides the error details when NODE_ENV is unset', async () => {
			await withNodeEnv(undefined, async () => {
				const reply = await fail(rejecting(new Error('broken')));

				expect(reply.text).toContain('<pre>Internal Server Error</pre>');
				expect(reply.text).not.toContain('broken');
			});
		});

		it('answers an error without a message with its status text', async () => {
			await withNodeEnv('development', async () => {
				const reply = await fail((_req, _res, next) => next(Object.create(null)));

				expect(reply.status).toBe(500);
				expect(reply.text).toContain('<pre>Internal Server Error</pre>');
			});
		});

		it('answers after the request body the handler did not read', async () => {
			const reply = await fail(rejecting(new Error('broken')), {
				method: 'POST',
				headers: { 'content-type': 'application/octet-stream' },
				body: Buffer.alloc(1024 * 1024),
			});

			expect(reply.status).toBe(500);
		});

		it('answers only once the request body has arrived', async () => {
			const port = await portOf(serve(rejecting(new Error('broken')), { prefix: '', path: '/upload' }));
			let bodyEnded = false;

			const answeredAfterBody = await new Promise<boolean>((resolve, reject) => {
				const req = httpRequest({ host: HOST, port, path: '/upload/x', method: 'POST' }, (res) => {
					res.resume();
					resolve(bodyEnded);
				});
				req.on('error', reject);
				req.write('first part');
				setTimeout(() => {
					bodyEnded = true;
					req.end('last part');
				}, 200);
			});

			expect(answeredAfterBody).toBe(true);
		});

		it.each([
			['in the same tick', async () => undefined],
			['later', () => new Promise((resolve) => setTimeout(resolve, 20))],
		])('keeps the connection open when the handler fails %s after answering', async (_when, beforeFailing) => {
			const { server } = createServer([
				[
					async (_req, res) => {
						res.end('answered');
						await beforeFailing();
						throw new Error('broken');
					},
					{ prefix: '', path: '/avatar' },
				],
				[(_req, res) => setTimeout(() => res.end('next'), 50), { prefix: '', path: '/next' }],
			]);
			let connections = 0;
			server.on('connection', () => connections++);
			const agent = new Agent({ keepAlive: true, maxSockets: 1 });

			try {
				await withNodeEnv('development', async () => {
					expect((await send(server, '/avatar/x', { agent })).text).toBe('answered');
					expect((await send(server, '/next/x', { agent })).text).toBe('next');
					expect(connections).toBe(1);
					expect(consoleError).toHaveBeenCalled();
				});
			} finally {
				agent.destroy();
			}
		});

		it('closes the connection when the handler starts the response while the request body arrives', async () => {
			const port = await portOf(
				serve(
					(_req, res, next) => {
						next(new Error('broken'));
						setTimeout(() => res.writeHead(200).write('partial'), 20);
					},
					{ prefix: '', path: '/upload' },
				),
			);

			await expect(
				new Promise((resolve, reject) => {
					const req = httpRequest({ host: HOST, port, path: '/upload/x', method: 'POST' }, (res) => {
						res.resume();
						res.on('end', resolve);
						res.on('error', reject);
					});
					req.on('error', reject);
					req.write('first part');
					setTimeout(() => req.end('last part'), 100);
				}),
			).rejects.toThrow();
		});

		it('closes the connection when the response had already started', async () => {
			await expect(
				fail(async (_req, res) => {
					res.writeHead(200);
					res.write('partial');
					throw new Error('broken');
				}),
			).rejects.toThrow();
		});
	});
});
