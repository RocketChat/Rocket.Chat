import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

describe('runtimeConfig', () => {
	let runtimeConfig: typeof import('./runtimeConfig');

	const config = {
		ROOT_URL: 'http://localhost:3000/chat',
		ROOT_URL_PATH_PREFIX: '/chat',
	};

	before(async () => {
		mock.module('../rootUrl', {
			exports: { getRootUrl: () => config.ROOT_URL, getRootUrlPathPrefix: () => config.ROOT_URL_PATH_PREFIX },
		});
		mock.module('./clientVersion', {
			exports: { getClientVersion: () => ({ _id: 'web.browser', version: 'v', versionRefreshable: 'v', versionNonRefreshable: 'v' }) },
		});
		runtimeConfig = await import('./runtimeConfig');
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		config.ROOT_URL = 'http://localhost:3000/chat';
	});

	const blockContent = (tag: string) =>
		tag.match(/^<script type="application\/json" id="rc-runtime-config">(.*)<\/script>$/)?.[1] as string;

	it('carries only what the client reads', () => {
		expect(runtimeConfig.getRuntimeConfig()).to.deep.equal({
			ROOT_URL: 'http://localhost:3000/chat',
			ROOT_URL_PATH_PREFIX: '/chat',
			autoupdate: { versions: { 'web.browser': { versionRefreshable: 'v', versionNonRefreshable: 'v' } } },
		});
	});

	it('is a JSON data block that parses back to the config', () => {
		expect(JSON.parse(blockContent(runtimeConfig.runtimeConfigTag()))).to.deep.equal(runtimeConfig.getRuntimeConfig());
	});

	it('cannot be closed by a value it carries', () => {
		config.ROOT_URL = 'https://chat.example.com/</script><script>alert(1)</script>';

		const tag = runtimeConfig.runtimeConfigTag();
		expect(tag.match(/<\/script>/g)).to.have.lengthOf(1);
		expect(JSON.parse(blockContent(tag)).ROOT_URL).to.equal('https://chat.example.com/</script><script>alert(1)</script>');
	});

	it('follows Site_Url', () => {
		config.ROOT_URL = 'https://chat.example.com/chat';

		expect(JSON.parse(blockContent(runtimeConfig.runtimeConfigTag())).ROOT_URL).to.equal('https://chat.example.com/chat');
	});
});
