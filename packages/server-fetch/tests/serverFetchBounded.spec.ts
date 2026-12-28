import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import { mock } from 'node:test';

import { serverFetchBounded } from '../src';

// Exercise node-fetch v2 down to ClientRequest without opening sockets.
const url = 'http://fixture.invalid/resource';
const options = { ignoreSsrfValidation: true } as const;

for (const [statusCode, headers, expected] of [
	[200, {}, /too-large/],
	[404, {}, /too-large/],
	[503, {}, /too-large/],
	[307, { location: '/next' }, /redirect/],
	[200, { 'content-encoding': 'gzip' }, /encoding/],
	[200, { 'transfer-encoding': 'gzip, chunked' }, /encoding/],
	[200, {}, /deadline/],
] as const) {
	it(`aborts the original request on ${statusCode} ${expected.source} (${Object.keys(headers).join() || 'no headers'})`, async () => {
		let aborted = false;
		const response = Object.assign(new PassThrough(), { statusCode, headers });
		const request = mock.method(http, 'request', () => {
			const req = Object.assign(new PassThrough(), {
				abort() {
					aborted = true;
					response.destroy();
				},
			});
			queueMicrotask(() => {
				req.emit('response', response);
				response.write(Buffer.alloc(expected.source === 'deadline' ? 4 : 5));
			});
			return req;
		});
		try {
			await assert.rejects(serverFetchBounded(url, { ...options, timeout: 100 }, 4), expected);
			assert.equal(request.mock.callCount(), 1);
			assert.equal(aborted, true);
		} finally {
			request.mock.restore();
		}
	});
}
