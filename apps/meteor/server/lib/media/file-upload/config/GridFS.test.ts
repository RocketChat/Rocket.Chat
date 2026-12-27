import type http from 'node:http';
import { PassThrough, Readable, type Writable } from 'node:stream';
import { before, after, beforeEach, describe, it, mock } from 'node:test';
import zlib from 'node:zlib';

import { expect } from 'chai';

const collectStream = (stream: Readable): Promise<Buffer> =>
	new Promise((resolve, reject) => {
		const chunks: Buffer[] = [];
		stream.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
		stream.on('end', () => resolve(Buffer.concat(chunks)));
		stream.on('error', reject);
	});

const createMockResponse = () => {
	const headers = new Map<string, string | number>();

	const res = Object.assign(new PassThrough(), {
		statusCode: 200,
		setHeader(name: string, value: string | number) {
			headers.set(name.toLowerCase(), value);
		},
		getHeader(name: string) {
			return headers.get(name.toLowerCase());
		},
		removeHeader(name: string) {
			headers.delete(name.toLowerCase());
		},
		writeHead(code: number) {
			this.statusCode = code;
		},
	});

	return { res, headers };
};

describe('GridFS file download', () => {
	const stores: Record<string, { get: (file: object, req: http.IncomingMessage, res: http.ServerResponse) => Promise<void> }> = {};
	let rs: Readable;
	let readStreamCalls: Array<{ fileId: string; options?: { start?: number; end?: number } }>;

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
		readStreamCalls = [];
	});

	after(() => mock.restoreAll());

	it('should stop reading the file when the response is closed', async () => {
		rs = new Readable({
			read() {
				this.push(Buffer.alloc(64 * 1024));
			},
		});
		const res = Object.assign(new PassThrough(), { setHeader: () => undefined, removeHeader: () => undefined, writeHead: () => undefined });

		await stores['GridFS:Uploads'].get(
			{ _id: 'file', store: 'GridFS:Uploads' },
			{ headers: {} } as http.IncomingMessage,
			res as unknown as http.ServerResponse,
		);
		res.destroy();
		await new Promise(setImmediate);

		expect(rs.destroyed).to.be.true;
	});

	it('should skip gzip compression for incompressible binary and octet-stream files', async () => {
		for (const type of ['image/png', 'video/mp4', 'application/octet-stream']) {
			const payload = Buffer.from('binary-payload-bytes');
			rs = Readable.from([payload]);
			const { res, headers } = createMockResponse();

			await stores['GridFS:Uploads'].get(
				{ _id: 'bin-file', store: 'GridFS:Uploads', type, size: payload.length, name: 'photo.png' },
				{ headers: { 'accept-encoding': 'gzip, deflate' } } as http.IncomingMessage,
				res as unknown as http.ServerResponse,
			);

			const body = await collectStream(res);
			expect(headers.get('content-encoding')).to.equal(undefined);
			expect(headers.get('content-length')).to.equal(payload.length);
			expect(body.equals(payload)).to.be.true;
		}
	});

	it('should still gzip compressible text and JSON files when accepted', async () => {
		const payload = Buffer.from(JSON.stringify({ hello: 'world'.repeat(50) }));
		rs = Readable.from([payload]);
		const { res, headers } = createMockResponse();

		await stores['GridFS:Uploads'].get(
			{ _id: 'json-file', store: 'GridFS:Uploads', type: 'application/json', size: payload.length, name: 'data.json' },
			{ headers: { 'accept-encoding': 'gzip' } } as http.IncomingMessage,
			res as unknown as http.ServerResponse,
		);

		const body = await collectStream(res);
		expect(headers.get('content-encoding')).to.equal('gzip');
		expect(headers.get('content-length')).to.equal(undefined);
		expect(zlib.gunzipSync(body).equals(payload)).to.be.true;
	});

	it('should pass byte ranges directly to GridFS getReadStream without write-after-end errors', async () => {
		const rangeChunk = Buffer.from('bcde');
		rs = Readable.from([rangeChunk]);
		const { res, headers } = createMockResponse();

		await stores['GridFS:Uploads'].get(
			{ _id: 'range-file', store: 'GridFS:Uploads', type: 'text/plain', size: 10, name: 'clip.txt' },
			{ headers: { 'range': 'bytes=1-4', 'accept-encoding': 'gzip' } } as http.IncomingMessage,
			res as unknown as http.ServerResponse,
		);

		const body = await collectStream(res);
		expect(readStreamCalls).to.deep.equal([{ fileId: 'range-file', options: { start: 1, end: 4 } }]);
		expect(res.statusCode).to.equal(206);
		expect(headers.get('content-encoding')).to.equal(undefined);
		expect(headers.get('content-range')).to.equal('bytes 1-4/10');
		expect(headers.get('content-length')).to.equal(4);
		expect(body.equals(rangeChunk)).to.be.true;
	});

	it('should return 416 without opening a GridFS stream for out-of-range requests', async () => {
		const { res, headers } = createMockResponse();

		await stores['GridFS:Uploads'].get(
			{ _id: 'range-file', store: 'GridFS:Uploads', type: 'video/mp4', size: 10, name: 'clip.mp4' },
			{ headers: { range: 'bytes=20-30' } } as http.IncomingMessage,
			res as unknown as http.ServerResponse,
		);

		expect(res.statusCode).to.equal(416);
		expect(headers.get('content-range')).to.equal('bytes */10');
		expect(readStreamCalls).to.have.lengthOf(0);
	});
});
