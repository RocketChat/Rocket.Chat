import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { createRootApp } from '@rocket.chat/http-router';
import type { RootApp } from '@rocket.chat/http-router';
import { expect } from 'chai';

describe('runtimeConfig', () => {
	let runtimeConfig: typeof import('./runtimeConfig');
	let httpApp: RootApp;
	let cspEnabled = false;
	let inheritedConfig: unknown;

	const config = {
		ROOT_URL: 'http://localhost:3000/chat',
		ROOT_URL_PATH_PREFIX: '/chat',
	};

	before(async () => {
		inheritedConfig = (globalThis as { __meteor_runtime_config__?: unknown }).__meteor_runtime_config__;
		Object.assign(globalThis, { __meteor_runtime_config__: config });
		httpApp = createRootApp();
		httpApp.notFound((c) => c.text('fallback', 404));
		mock.module('../http/httpServer', { exports: { httpApp } });
		mock.module('../cors/cors', { exports: { setStaticFilesHeaders: () => undefined } });
		mock.module('./clientVersion', {
			exports: { getClientVersion: () => ({ _id: 'web.browser', version: 'v', versionRefreshable: 'v', versionNonRefreshable: 'v' }) },
		});
		mock.module('../../settings', { exports: { settings: { get: (id: string) => id === 'Enable_CSP' && cspEnabled } } });
		runtimeConfig = await import('./runtimeConfig');
	});

	after(() => {
		mock.restoreAll();
		Object.assign(globalThis, { __meteor_runtime_config__: inheritedConfig });
	});

	beforeEach(() => {
		cspEnabled = false;
		config.ROOT_URL = 'http://localhost:3000/chat';
	});

	const send = (target: string) => httpApp.request(target, {}, { incoming: { url: target }, outgoing: {} });

	const externalSrc = () => {
		cspEnabled = true;
		return runtimeConfig.runtimeConfigTag().match(/src="([^"]+)"/)?.[1] as string;
	};

	it('carries only what the client reads', () => {
		expect(runtimeConfig.getRuntimeConfig()).to.deep.equal({
			ROOT_URL: 'http://localhost:3000/chat',
			ROOT_URL_PATH_PREFIX: '/chat',
			isModern: true,
			autoupdate: { versions: { 'web.browser': { versionRefreshable: 'v', versionNonRefreshable: 'v' } } },
		});
	});

	it('is inline while the Content-Security-Policy is off', () => {
		const tag = runtimeConfig.runtimeConfigTag();
		expect(tag).to.match(
			/^<script type="text\/javascript">__meteor_runtime_config__ = JSON\.parse\(decodeURIComponent\(".*"\)\)<\/script>$/,
		);
		const serialized = tag.match(/decodeURIComponent\((".*")\)\)/)?.[1] as string;
		expect(JSON.parse(decodeURIComponent(JSON.parse(serialized)))).to.deep.equal(runtimeConfig.getRuntimeConfig());
	});

	it('is a script under the path prefix, named by its hash, while the Content-Security-Policy is on', async () => {
		const src = externalSrc();
		expect(src).to.match(/^\/chat\/meteor_runtime_config\.js\?hash=[0-9a-f]{40}$/);

		const res = await send(src);
		expect(res.status).to.equal(200);
		expect(res.headers.get('Content-Type')).to.equal('application/javascript; charset=UTF-8');
		expect(res.headers.get('Cache-Control')).to.equal('public, max-age=3600');
		expect(await res.text()).to.equal(`__meteor_runtime_config__ = ${JSON.stringify(runtimeConfig.getRuntimeConfig())};`);
	});

	it('answers 404 to another hash, and to the old one once Site_Url changes', async () => {
		expect((await send('/chat/meteor_runtime_config.js?hash=0000')).status).to.equal(404);
		expect((await send('/chat/meteor_runtime_config.js')).status).to.equal(404);

		const before = externalSrc();
		config.ROOT_URL = 'https://chat.example.com/chat';
		const now = externalSrc();
		expect(now).to.not.equal(before);
		expect((await send(before)).status).to.equal(404);
		expect((await send(now)).status).to.equal(200);
	});

	it('hands on paths outside the prefix and below the file', async () => {
		const hash = externalSrc().split('hash=')[1];
		expect(await (await send(`/meteor_runtime_config.js?hash=${hash}`)).text()).to.equal('fallback');
		expect(await (await send(`/chat/meteor_runtime_config.js/x?hash=${hash}`)).text()).to.equal('fallback');
	});
});
