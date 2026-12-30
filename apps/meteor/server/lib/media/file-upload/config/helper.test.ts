import type { IncomingMessage } from 'node:http';
import { describe, it } from 'node:test';

import { expect } from 'chai';

import { forceDownload, getContentDisposition } from './helper';

const request = (url?: string) => ({ url }) as IncomingMessage;

describe('file upload request helpers', () => {
	for (const [url, forced, disposition] of [
		['/file-upload/id/a.png', false, 'attachment'],
		['/file-upload/id/a.png?download', true, 'attachment'],
		['/file-upload/id/a.png?download=', true, 'attachment'],
		['/file-upload/id/a.png?contentDisposition=attachment', true, 'attachment'],
		['/file-upload/id/a.png?contentDisposition=inline', false, 'inline'],
		['//?contentDisposition=inline', false, 'inline'],
		[undefined, false, 'attachment'],
	] as const) {
		it(`should answer ${url} with ${disposition}, ${forced ? '' : 'not '}forcing the download`, () => {
			expect(forceDownload(request(url))).to.equal(forced);
			expect(getContentDisposition(request(url))).to.equal(disposition);
		});
	}
});
