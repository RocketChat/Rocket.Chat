import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

describe('addServerUrlToIndex', () => {
	let addServerUrlToIndex: typeof import('./Assets').addServerUrlToIndex;
	let rootUrl = 'http://localhost:3000';

	before(async () => {
		mock.module('../rootUrl', { exports: { getRootUrl: () => rootUrl } });
		({ addServerUrlToIndex } = await import('./Assets'));
	});
	after(() => mock.restoreAll());

	it('should do nothing if "file" has no <body> tag', () => {
		const file = addServerUrlToIndex('file');
		expect(file).to.equal('file');
	});
	it('should replace <body> with an script tag containing the SERVER_URL inside', () => {
		const file = addServerUrlToIndex('<html><body></body></html>');
		expect(file).to.equal("<html><body><script> SERVER_URL = 'http://localhost:3000'; </script></body></html>");
	});
	it('should remove any trailing / from the SERVER_URL', () => {
		rootUrl = 'http://localhost:3000/';
		const file = addServerUrlToIndex('<html><body></body></html>');
		expect(file).to.equal("<html><body><script> SERVER_URL = 'http://localhost:3000'; </script></body></html>");
	});
	it('should use the value from the global variable always', () => {
		const file = addServerUrlToIndex('<html><body></body></html>');
		expect(file).to.equal("<html><body><script> SERVER_URL = 'http://localhost:3000'; </script></body></html>");

		rootUrl = 'http://kodiak.rocket.chat/';
		const file2 = addServerUrlToIndex('<html><body></body></html>');
		expect(file2).to.equal("<html><body><script> SERVER_URL = 'http://kodiak.rocket.chat'; </script></body></html>");
	});
});
