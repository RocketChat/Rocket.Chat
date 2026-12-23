import type http from 'node:http';
import { PassThrough, Readable, type Writable } from 'node:stream';
import { before, after, describe, it, mock } from 'node:test';

import { expect } from 'chai';

describe('GridFS file download', () => {
	const stores: Record<string, { get: (file: object, req: http.IncomingMessage, res: http.ServerResponse) => Promise<void> }> = {};
	let rs: Readable;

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
						getReadStream: async () => rs,
						transformRead: (from: Readable, to: Writable) => from.pipe(to),
						onReadError: () => undefined,
					}),
				},
			},
		});
		await import('./GridFS');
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
});
