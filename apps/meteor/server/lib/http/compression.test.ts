import http from 'node:http';
import type { IncomingMessage, OutgoingHttpHeaders, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it, mock } from 'node:test';
import zlib from 'node:zlib';

import { RESPONSE_ALREADY_SENT, createNodeServer, createRootApp, nodeHandler } from '@rocket.chat/http-router';
import type { RootApp } from '@rocket.chat/http-router';
import { expect } from 'chai';
import compression from 'compression';
import express from 'express';

import { compressResponses, leaveCompressionToRootApp, negotiateEncoding } from './compression';

type NodeRequestHandler = (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => void;

type Answer = { status: number; headers: http.IncomingHttpHeaders; body: Buffer };

const LARGE_TEXT = 'compressible text '.repeat(200);
const SMALL_TEXT = 'x'.repeat(100);
const LARGE_STREAM_CHUNK = 'streamed text '.repeat((64 * 1024) / 14);
const LARGE_STREAM_CHUNKS = 40;
const LARGE_JSON = { items: Array.from({ length: 100 }, (_, i) => ({ id: i, name: `item ${i}` })) };

const servers: Server[] = [];

describe('compression', () => {
	after(() => servers.forEach((server) => server.close()));

	const listen = async (server: Server): Promise<string> => {
		servers.push(server);
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	};

	const send = (base: string, path: string, { method = 'GET', headers = {} }: { method?: string; headers?: OutgoingHttpHeaders } = {}) =>
		new Promise<Answer>((resolve, reject) => {
			http
				.request(`${base}${path}`, { method, headers: { 'accept-encoding': 'gzip, deflate, br', ...headers } }, (res) => {
					const chunks: Buffer[] = [];
					res.on('data', (chunk: Buffer) => chunks.push(chunk));
					res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
				})
				.on('error', reject)
				.end();
		});

	const decoded = ({ headers, body }: Answer): string => {
		switch (headers['content-encoding']) {
			case 'gzip':
				return zlib.gunzipSync(body).toString();
			case 'deflate':
				return zlib.inflateSync(body).toString();
			default:
				return body.toString();
		}
	};

	const rootAppWithCompression = (): RootApp => {
		const app = createRootApp();
		app.use(compressResponses);
		return app;
	};

	describe('negotiateEncoding', () => {
		// What Meteor's compressor (compression 1.7.4) answers to each Accept-Encoding
		const meteorChoices: [string | undefined, string][] = [
			[undefined, 'identity'],
			['', 'identity'],
			['identity', 'identity'],
			['gzip', 'gzip'],
			['deflate', 'deflate'],
			['br', 'identity'],
			['br, gzip', 'gzip'],
			['gzip, deflate, br', 'gzip'],
			['gzip;q=0.5, br;q=1', 'gzip'],
			['*', 'gzip'],
			['deflate;q=1, gzip;q=0.5', 'gzip'],
			['deflate, gzip', 'gzip'],
			['deflate, identity;q=1, gzip;q=0.5', 'identity'],
			['deflate;q=1, gzip;q=0', 'deflate'],
			['identity;q=0, br', 'identity'],
			['identity;q=0', 'identity'],
			['*;q=0', 'identity'],
			['gzip;q=0, *', 'deflate'],
			['deflate, *', 'gzip'],
			['x-gzip', 'identity'],
			['GZIP', 'gzip'],
			['compress, deflate', 'deflate'],
		];

		for (const [acceptEncoding, expected] of meteorChoices) {
			it(`chooses ${expected} for ${JSON.stringify(acceptEncoding ?? null)}, as Meteor's compressor does`, () => {
				const headers = acceptEncoding === undefined ? {} : { 'accept-encoding': acceptEncoding };

				expect(negotiateEncoding({ headers })).to.equal(expected);
			});
		}
	});

	describe('compressResponses', () => {
		let base: string;

		const app = rootAppWithCompression();
		app.get('/large-json', (c) => c.json(LARGE_JSON));
		app.get('/small-json', (c) => c.json({ ok: true }));
		app.get('/large-text', (c) => c.text(LARGE_TEXT));
		app.get('/no-transform', (c) => c.text(LARGE_TEXT, 200, { 'Cache-Control': 'public, no-transform' }));
		app.get('/png', (c) => c.body(Buffer.alloc(4096), 200, { 'Content-Type': 'image/png' }));
		app.get('/vary', (c) => c.text(LARGE_TEXT, 200, { Vary: 'Origin' }));
		app.get('/not-modified', (c) => c.body(null, 304, { 'Content-Type': 'text/css; charset=UTF-8', 'ETag': '"x"' }));
		app.get('/no-content', (c) => c.body(null, 204, { 'Content-Type': 'application/json' }));
		app.get('/stream', (c) => {
			const chunks = [LARGE_TEXT.slice(0, 1000), LARGE_TEXT.slice(1000)];
			const body = new ReadableStream({
				pull(controller) {
					const chunk = chunks.shift();
					if (chunk === undefined) {
						controller.close();
						return;
					}
					controller.enqueue(new TextEncoder().encode(chunk));
				},
			});
			return c.body(body, 200, { 'Content-Type': 'text/plain' });
		});
		app.get('/large-stream', (c) => {
			let left = LARGE_STREAM_CHUNKS;
			const body = new ReadableStream({
				pull(controller) {
					if (left-- === 0) {
						controller.close();
						return;
					}
					controller.enqueue(new TextEncoder().encode(LARGE_STREAM_CHUNK));
				},
			});
			return c.body(body, 200, { 'Content-Type': 'text/plain' });
		});
		app.get('/self-gzipped', (c) => {
			c.env.outgoing.setHeader('Content-Type', 'text/plain');
			c.env.outgoing.setHeader('Content-Encoding', 'gzip');
			c.env.outgoing.end(zlib.gzipSync(LARGE_TEXT));
			return RESPONSE_ALREADY_SENT;
		});
		app.get(
			'/node-handler',
			nodeHandler((_req, res) => {
				res.setHeader('Content-Type', 'text/plain');
				res.write(LARGE_TEXT.slice(0, 1000));
				res.end(LARGE_TEXT.slice(1000));
			}),
		);

		const expressApp = express();
		expressApp.get('/express/large', (_req, res) => {
			res.type('text/plain').send(LARGE_TEXT);
		});
		app.use('/express/*', nodeHandler(expressApp));

		const firstEventSent = Promise.withResolvers<void>();
		const endEventStream = Promise.withResolvers<void>();
		app.get('/events', (c) => {
			const body = new ReadableStream({
				async start(controller) {
					controller.enqueue(new TextEncoder().encode('data: first\n\n'));
					firstEventSent.resolve();
					await endEventStream.promise;
					controller.close();
				},
			});
			return c.body(body, 200, { 'Content-Type': 'text/event-stream' });
		});

		app.get(
			'/endless',
			nodeHandler((_req, res) => {
				res.setHeader('Content-Type', 'text/plain');
				const pump = () => {
					if (res.destroyed) {
						res.end();
						return;
					}
					res.write(LARGE_TEXT);
					setImmediate(pump);
				};
				pump();
			}),
		);

		before(async () => {
			base = await listen(createNodeServer(app));
		});

		it('gzips a JSON response of 1 KB or more, without a Content-Length, varied on Accept-Encoding', async () => {
			const answer = await send(base, '/large-json');

			expect(answer.headers['content-encoding']).to.equal('gzip');
			expect(answer.headers).to.not.have.property('content-length');
			expect(answer.headers.vary).to.equal('Accept-Encoding');
			expect(JSON.parse(decoded(answer))).to.deep.equal(LARGE_JSON);
		});

		it('sends a large streamed body whole, without piling up a listener for every chunk it waits on', async () => {
			const warnings: Error[] = [];
			const onWarning = (warning: Error) => warnings.push(warning);
			process.on('warning', onWarning);

			try {
				const answer = await send(base, '/large-stream');

				expect(answer.headers['content-encoding']).to.equal('gzip');
				expect(decoded(answer)).to.equal(LARGE_STREAM_CHUNK.repeat(LARGE_STREAM_CHUNKS));
				await new Promise((resolve) => setImmediate(resolve));
				expect(warnings.map(({ name }) => name)).to.not.include('MaxListenersExceededWarning');
			} finally {
				process.off('warning', onWarning);
			}
		});

		it('leaves a response under 1 KB uncompressed, but varied on Accept-Encoding', async () => {
			const answer = await send(base, '/small-json');

			expect(answer.headers).to.not.have.property('content-encoding');
			expect(answer.headers['content-length']).to.equal(String(answer.body.length));
			expect(answer.headers.vary).to.equal('Accept-Encoding');
		});

		it('sends deflate only to a client that refuses gzip', async () => {
			const deflateOnly = await send(base, '/large-text', { headers: { 'accept-encoding': 'deflate' } });
			const deflatePreferred = await send(base, '/large-text', { headers: { 'accept-encoding': 'deflate;q=1, gzip;q=0.5' } });

			expect(deflateOnly.headers['content-encoding']).to.equal('deflate');
			expect(decoded(deflateOnly)).to.equal(LARGE_TEXT);
			expect(deflatePreferred.headers['content-encoding']).to.equal('gzip');
		});

		it('never answers with Brotli', async () => {
			const brotliOnly = await send(base, '/large-text', { headers: { 'accept-encoding': 'br' } });
			const brotliPreferred = await send(base, '/large-text', { headers: { 'accept-encoding': 'br;q=1, gzip;q=0.5' } });

			expect(brotliOnly.headers).to.not.have.property('content-encoding');
			expect(brotliPreferred.headers['content-encoding']).to.equal('gzip');
		});

		it('leaves the response alone for identity, x-no-compression, HEAD and Cache-Control: no-transform', async () => {
			const identity = await send(base, '/large-text', { headers: { 'accept-encoding': 'identity' } });
			const noCompression = await send(base, '/large-text', { headers: { 'x-no-compression': '1' } });
			const head = await send(base, '/large-text', { method: 'HEAD' });
			const noTransform = await send(base, '/no-transform');

			for (const answer of [identity, noCompression, noTransform]) {
				expect(answer.headers).to.not.have.property('content-encoding');
				expect(answer.headers['content-length']).to.equal(String(Buffer.byteLength(LARGE_TEXT)));
				expect(decoded(answer)).to.equal(LARGE_TEXT);
			}
			expect(noCompression.headers).to.not.have.property('vary');
			expect(head.headers).to.not.have.property('content-encoding');
		});

		it('leaves a type that is not compressible alone', async () => {
			const answer = await send(base, '/png');

			expect(answer.headers).to.not.have.property('content-encoding');
			expect(answer.headers).to.not.have.property('vary');
		});

		it('adds Accept-Encoding to the Vary header the route set', async () => {
			const answer = await send(base, '/vary');

			expect(answer.headers.vary).to.equal('Origin, Accept-Encoding');
		});

		it('answers 304 and 204 without a body, with the Content-Encoding of the chosen encoding, as Meteor does', async () => {
			for (const [acceptEncoding, contentEncoding] of [
				['gzip, deflate, br', 'gzip'],
				['deflate', 'deflate'],
				['identity', undefined],
			] as const) {
				const headers = { 'accept-encoding': acceptEncoding };

				for (const [path, status] of [
					['/not-modified', 304],
					['/no-content', 204],
				] as const) {
					const answer = await send(base, path, { headers });

					expect(answer.status).to.equal(status);
					expect(answer.body).to.have.length(0);
					expect(answer.headers['content-encoding'], `${path} for ${acceptEncoding}`).to.equal(contentEncoding);
				}
			}
		});

		it('compresses a streamed body', async () => {
			const answer = await send(base, '/stream');

			expect(answer.headers['content-encoding']).to.equal('gzip');
			expect(decoded(answer)).to.equal(LARGE_TEXT);
		});

		it('compresses what a Node handler writes to the response', async () => {
			const answer = await send(base, '/node-handler');

			expect(answer.headers['content-encoding']).to.equal('gzip');
			expect(decoded(answer)).to.equal(LARGE_TEXT);
		});

		it('compresses what an Express app mounted on the root app sends', async () => {
			const answer = await send(base, '/express/large');

			expect(answer.headers['content-encoding']).to.equal('gzip');
			expect(answer.headers).to.not.have.property('content-length');
			expect(decoded(answer)).to.equal(LARGE_TEXT);
		});

		it('does not compress again a response that sets its own Content-Encoding', async () => {
			const answer = await send(base, '/self-gzipped');

			expect(answer.headers['content-encoding']).to.equal('gzip');
			expect(zlib.gunzipSync(answer.body).toString()).to.equal(LARGE_TEXT);
		});

		it('delivers an event of an event stream before the stream ends, uncompressed', async () => {
			const firstChunk = await new Promise<{ headers: http.IncomingHttpHeaders; chunk: string }>((resolve, reject) => {
				http
					.get(`${base}/events`, { headers: { 'accept-encoding': 'gzip' } }, (res) => {
						res.once('data', (chunk: Buffer) => resolve({ headers: res.headers, chunk: chunk.toString() }));
					})
					.on('error', reject)
					.end();
			});
			endEventStream.resolve();

			expect(firstChunk.headers).to.not.have.property('content-encoding');
			expect(firstChunk.chunk).to.equal('data: first\n\n');
		});

		it('releases the compression stream of a download the client abandons', async () => {
			const streams: zlib.Gzip[] = [];
			const createGzip = zlib.createGzip.bind(zlib);
			mock.method(zlib, 'createGzip', (options?: zlib.ZlibOptions) => {
				const stream = createGzip(options);
				streams.push(stream);
				return stream;
			});

			try {
				await new Promise<void>((resolve, reject) => {
					const req = http.get(`${base}/endless`, { headers: { 'accept-encoding': 'gzip' } }, (res) => {
						res.once('data', () => {
							req.destroy();
							resolve();
						});
					});
					req.on('error', (err) => (req.destroyed ? undefined : reject(err)));
				});

				for (let attempt = 0; attempt < 50 && !streams.every((stream) => stream.destroyed); attempt++) {
					await new Promise((resolve) => setTimeout(resolve, 20));
				}

				expect(streams).to.have.length(1);
				expect(streams[0].destroyed).to.equal(true);
			} finally {
				mock.restoreAll();
			}
		});
	});

	describe('leaveCompressionToRootApp', () => {
		type FakeMeteorApp = NodeRequestHandler & { router: { stack: { name: string; handle: NodeRequestHandler }[] } };

		const meteorFilter = (req: IncomingMessage, res: ServerResponse) =>
			!req.headers['x-no-compression'] && compression.filter(req as Parameters<typeof compression.filter>[0], res as never);

		// Stands for Meteor's Express 5 app: its compressor, then the handlers behind it
		const fakeMeteorApp = (handlers: Record<string, NodeRequestHandler>) => {
			const meteorCompressor = compression({ filter: meteorFilter }) as unknown as NodeRequestHandler;
			const compressedByMeteor: IncomingMessage[] = [];
			const stack = [
				{
					name: 'compression',
					handle: ((req, res, next) => {
						compressedByMeteor.push(req);
						meteorCompressor(req, res, next);
					}) as NodeRequestHandler,
				},
				{ name: 'handlers', handle: ((req, res, next) => (handlers[req.url ?? ''] ?? next)(req, res, next)) as NodeRequestHandler },
			];
			const handle: NodeRequestHandler = (req, res) => {
				const run = (index: number): void => {
					const layer = stack[index];
					if (!layer) {
						res.statusCode = 404;
						res.end();
						return;
					}
					layer.handle(req, res, () => run(index + 1));
				};
				run(0);
			};
			const meteorApp: FakeMeteorApp = Object.assign(handle, { router: { stack } });
			return { meteorApp, compressedByMeteor };
		};

		const fallbackHandlers: Record<string, NodeRequestHandler> = {
			'/small-without-length': (_req, res) => {
				res.setHeader('Content-Type', 'text/plain');
				res.end(SMALL_TEXT);
			},
			'/large': (_req, res) => {
				res.setHeader('Content-Type', 'text/plain');
				res.write(LARGE_TEXT.slice(0, 1000));
				res.end(LARGE_TEXT.slice(1000));
			},
		};

		const fallingBackTo = async (meteorApp: NodeRequestHandler) => {
			const app = rootAppWithCompression();
			app.notFound((c) => {
				meteorApp(c.env.incoming, c.env.outgoing, () => undefined);
				return RESPONSE_ALREADY_SENT;
			});
			return listen(createNodeServer(app));
		};

		it('keeps a body under 1 KB that the fallback sends without a Content-Length uncompressed', async () => {
			const { meteorApp, compressedByMeteor } = fakeMeteorApp(fallbackHandlers);
			leaveCompressionToRootApp(meteorApp);
			const base = await fallingBackTo(meteorApp);

			const answer = await send(base, '/small-without-length');

			expect(answer.headers).to.not.have.property('content-encoding');
			expect(answer.body.toString()).to.equal(SMALL_TEXT);
			expect(compressedByMeteor).to.have.length(0);
		});

		it('gzips a large fallback body once', async () => {
			const { meteorApp, compressedByMeteor } = fakeMeteorApp(fallbackHandlers);
			leaveCompressionToRootApp(meteorApp);
			const base = await fallingBackTo(meteorApp);

			const answer = await send(base, '/large');

			expect(answer.headers['content-encoding']).to.equal('gzip');
			expect(zlib.gunzipSync(answer.body).toString()).to.equal(LARGE_TEXT);
			expect(compressedByMeteor).to.have.length(0);
		});

		it('honors x-no-compression on a fallback request', async () => {
			const { meteorApp } = fakeMeteorApp(fallbackHandlers);
			leaveCompressionToRootApp(meteorApp);
			const base = await fallingBackTo(meteorApp);

			const answer = await send(base, '/large', { headers: { 'x-no-compression': '1' } });

			expect(answer.headers).to.not.have.property('content-encoding');
			expect(answer.headers).to.not.have.property('vary');
			expect(answer.body.toString()).to.equal(LARGE_TEXT);
		});

		it('throws when the app has no compression middleware', () => {
			const { meteorApp } = fakeMeteorApp(fallbackHandlers);
			meteorApp.router.stack.shift();

			expect(() => leaveCompressionToRootApp(meteorApp)).to.throw("Meteor's app has no compression middleware to turn off");
		});
	});
});
