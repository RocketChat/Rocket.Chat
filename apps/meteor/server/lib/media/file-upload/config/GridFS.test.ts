import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { PassThrough, Readable, type Writable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { before, after, beforeEach, describe, it, mock } from 'node:test';
import zlib from 'node:zlib';

import { createNodeServer, createRootApp, nodeHandler } from '@rocket.chat/http-router';
import { expect } from 'chai';

import { compressResponses } from '../../../http/compression';

describe('GridFS file download', () => {
	const stores: Record<string, { get: (file: object, req: http.IncomingMessage, res: http.ServerResponse) => Promise<void> }> = {};
	let rs: Readable;
	const readStreamCalls: Array<{ fileId: string; options?: { start?: number; end?: number } }> = [];

	before(async () => {
		mock.module('../lib/FileUpload', {
			exports: {
				FileUpload: { configureUploadsStore: () => undefined, addExtensionTo: (file: object) => file },
				FileUploadClass: class {
					constructor(options: { name: string } & (typeof stores)[string]) {
						stores[options.name] = options;
					}
				},
			},
		});
		mock.module('../../../../ufs', {
			exports: {
				UploadFS: {
					getStore: () => ({
						getReadStream: async (fileId: string, _file: object, options?: { start?: number; end?: number }) => {
							readStreamCalls.push({ fileId, options });
							return rs;
						},
						transformRead: (from: Readable, to: Writable) => from.pipe(to),
						onReadError: () => undefined,
					}),
				},
			},
		});
		await import('./GridFS');
	});

	beforeEach(() => {
		readStreamCalls.length = 0;
	});

	after(() => mock.restoreAll());

	it('should stop reading the file when the response is closed', async () => {
		rs = new Readable({
			read() {
				this.push(Buffer.alloc(64 * 1024));
			},
		});
		const res = Object.assign(new PassThrough(), {
			setHeader: () => undefined,
			getHeader: () => undefined,
			appendHeader: () => undefined,
			writeHead: () => undefined,
		});

		await stores['GridFS:Uploads'].get(
			{ _id: 'file', store: 'GridFS:Uploads' },
			{ headers: {} } as http.IncomingMessage,
			res as unknown as http.ServerResponse,
		);
		res.destroy();
		await new Promise(setImmediate);

		expect(rs.destroyed).to.be.true;
	});

	describe('through the HTTP compression middleware', () => {
		const payload = Buffer.from('0123456789abcdef'.repeat(128));
		let server: http.Server;
		let url: string;

		before(async () => {
			const app = createRootApp();
			app.use(compressResponses);
			app.get(
				'/',
				nodeHandler((req, res, next) => {
					const file = { _id: 'file', store: 'GridFS:Uploads', type: req.headers.accept, size: payload.length };
					res.setHeader('Cache-Control', 'max-age=31536000');
					void stores[file.store].get(file, req, res).catch(next);
				}),
			);
			server = createNodeServer(app);
			await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
			url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
		});

		after(() => server.close());

		const download = async (type: string, encoding = 'gzip', range?: string, data = payload) => {
			rs = Readable.from([data]);
			const headers = { 'accept': type, 'accept-encoding': encoding, ...(range && { range }) };
			const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
				http.get(url, { headers }, resolve).on('error', reject);
			});
			return { status: res.statusCode, headers: res.headers, body: await buffer(res) };
		};

		for (const type of ['image/png', 'video/mp4', 'application/octet-stream']) {
			it(`keeps the original bytes and length for ${type}`, async () => {
				const { headers, body } = await download(type);

				expect(headers['content-encoding']).to.equal(undefined);
				expect(headers['content-length']).to.equal(String(payload.length));
				expect(headers['cache-control']).to.include('max-age=31536000');
				expect(body).to.deep.equal(payload);
			});
		}

		it('gzips compressible text', async () => {
			const { headers, body } = await download('text/plain');

			expect(headers['content-encoding']).to.equal('gzip');
			expect(headers['content-length']).to.equal(undefined);
			expect(zlib.gunzipSync(body)).to.deep.equal(payload);
		});

		it('respects refused encodings', async () => {
			const plain = await download('text/plain', 'gzip;q=0, deflate;q=0');
			expect(plain.headers['content-encoding']).to.equal(undefined);
			expect(plain.body).to.deep.equal(payload);

			const deflated = await download('application/json', 'gzip;q=0, deflate');
			expect(deflated.headers['content-encoding']).to.equal('deflate');
			expect(zlib.inflateSync(deflated.body)).to.deep.equal(payload);
		});

		it('serves the full encoded file when a range request refuses identity', async () => {
			const { status, headers, body } = await download('image/png', 'identity;q=0, gzip', 'bytes=0-1499');
			expect(status).to.equal(200);
			expect(headers['content-range']).to.equal(undefined);
			expect(headers['content-encoding']).to.equal('gzip');
			expect(zlib.gunzipSync(body)).to.deep.equal(payload);
		});

		for (const type of ['text/plain', 'application/octet-stream']) {
			it(`keeps the requested ${type} range uncompressed above the 1 KiB threshold`, async () => {
				const rangeChunk = payload.subarray(0, 1500);
				const { status, headers, body } = await download(type, 'gzip', 'bytes=0-1499', rangeChunk);

				expect(readStreamCalls).to.deep.equal([{ fileId: 'file', options: { start: 0, end: 1499 } }]);
				expect(status).to.equal(206);
				expect(headers['content-encoding']).to.equal(undefined);
				expect(headers['content-range']).to.equal('bytes 0-1499/2048');
				expect(headers['content-length']).to.equal('1500');
				expect(headers['cache-control']).to.equal('max-age=31536000, no-transform');
				expect(body).to.deep.equal(rangeChunk);
			});
		}

		it('returns 406 without opening a stream when no supported encoding is acceptable', async () => {
			const { status, body } = await download('text/plain', '*;q=0');
			expect(status).to.equal(406);
			expect(body.length).to.equal(0);
			expect(readStreamCalls).to.have.lengthOf(0);
		});

		it('returns 416 without opening a stream for an invalid range', async () => {
			const { status, headers } = await download('video/mp4', 'gzip', 'bytes=2048-');
			expect(status).to.equal(416);
			expect(headers['content-range']).to.equal('bytes */2048');
			expect(readStreamCalls).to.have.lengthOf(0);
		});
	});
});
