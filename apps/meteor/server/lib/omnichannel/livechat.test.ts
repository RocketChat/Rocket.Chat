import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { createRootApp } from '@rocket.chat/http-router';
import type { RootApp } from '@rocket.chat/http-router';
import { expect } from 'chai';

describe('livechat widget page', () => {
	let httpApp: RootApp;
	let allowedDomains = '';
	let headers: Map<string, string>;
	let inheritedConfig: unknown;

	before(async () => {
		inheritedConfig = (globalThis as { __meteor_runtime_config__?: unknown }).__meteor_runtime_config__;
		Object.assign(globalThis, { __meteor_runtime_config__: { ROOT_URL_PATH_PREFIX: '/chat' } });
		httpApp = createRootApp();
		httpApp.notFound((c) => c.text('page', 200));
		mock.module('../http/httpServer', { exports: { httpApp } });
		mock.module('../privateAssets', { exports: { readPrivateAssetText: async () => '<html><head></head><body>widget</body></html>' } });
		mock.module('../cors/cors', {
			exports: {
				setStaticFilesHeaders: (_req: unknown, res: { setHeader: (name: string, value: string) => void }) =>
					res.setHeader('Access-Control-Allow-Origin', '*'),
			},
		});
		mock.module('./Assets', { exports: { addServerUrlToIndex: (html: string) => html } });
		mock.module('../../settings', {
			exports: { settings: { get: (id: string) => (id === 'Livechat_AllowedDomainsList' ? allowedDomains : undefined) } },
		});
		await import('./livechat');
	});

	after(() => {
		mock.restoreAll();
		Object.assign(globalThis, { __meteor_runtime_config__: inheritedConfig });
	});

	beforeEach(() => {
		allowedDomains = '';
		headers = new Map([['content-security-policy', "default-src 'self'"]]);
	});

	const send = (target: string, referer?: string) => {
		const outgoing = {
			setHeader: (name: string, value: string) => headers.set(name.toLowerCase(), value),
			removeHeader: (name: string) => headers.delete(name.toLowerCase()),
		};
		return httpApp.request(target, {}, { incoming: { url: target, headers: { referer } }, outgoing });
	};

	it('answers the widget at /livechat and /livechat/ under the path prefix, without a Content-Security-Policy', async () => {
		for (const target of ['/chat/livechat', '/chat/livechat/', '/chat/livechat?mode=popout']) {
			const res = await send(target);
			expect(res.status).to.equal(200);
			expect(res.headers.get('Content-Type')).to.equal('text/html; charset=utf-8');
			expect(await res.text()).to.include('widget');
			expect(headers.has('content-security-policy')).to.equal(false);
			expect(headers.get('access-control-allow-origin')).to.equal('*');
		}
	});

	it('lets an allowed page frame the widget', async () => {
		allowedDomains = 'a.example.com, b.example.com';

		const res = await send('/chat/livechat', 'https://b.example.com/contact');

		expect(await res.text()).to.include('widget');
		expect(headers.get('content-security-policy')).to.equal('frame-ancestors https://b.example.com');
	});

	it('gives a page that may not frame the widget the web client page, which it may not frame', async () => {
		allowedDomains = 'a.example.com';

		const res = await send('/chat/livechat', 'https://evil.example.com/');

		expect(await res.text()).to.equal('page');
		expect(headers.get('content-security-policy')).to.equal("frame-ancestors 'none'");
	});

	it('hands on paths below the widget and outside the prefix', async () => {
		expect(await (await send('/chat/livechat/other')).text()).to.equal('page');
		expect(await (await send('/livechat')).text()).to.equal('page');
	});
});
