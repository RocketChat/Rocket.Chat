import { afterEach, beforeEach, describe, it } from 'node:test';

import { expect } from 'chai';

const modulePath = require.resolve('./rootUrl');

describe('ROOT_URL', () => {
	const { ROOT_URL } = process.env;
	let cached: NodeModule | undefined;

	beforeEach(() => {
		cached = require.cache[modulePath];
		delete require.cache[modulePath];
	});
	afterEach(() => {
		if (cached) require.cache[modulePath] = cached;
		else delete require.cache[modulePath];
		if (ROOT_URL === undefined) delete process.env.ROOT_URL;
		else process.env.ROOT_URL = ROOT_URL;
	});

	const pathPrefixOf = (rootUrl?: string): string => {
		if (rootUrl === undefined) delete process.env.ROOT_URL;
		else process.env.ROOT_URL = rootUrl;
		// oxlint-disable-next-line typescript/no-require-imports -- the module reads ROOT_URL once, so each test loads it again, synchronously
		return (require('./rootUrl') as typeof import('./rootUrl')).getRootUrlPathPrefix();
	};

	it('should have no path prefix when it is not set', () => {
		expect(pathPrefixOf()).to.equal('');
	});

	it('should have no path prefix when the URL has no path', () => {
		expect(pathPrefixOf('http://localhost:3000')).to.equal('');
	});

	it('should take the path prefix from the URL, without its trailing slash', () => {
		expect(pathPrefixOf('https://example.com/chat/')).to.equal('/chat');
	});

	for (const rootUrl of ['localhost:3000', 'chat.example.com:3000', 'chat.example.com', 'ftp://example.com']) {
		it(`should refuse ${rootUrl}`, () => {
			expect(() => pathPrefixOf(rootUrl)).to.throw('$ROOT_URL, if specified, must be an URL');
		});
	}
});
