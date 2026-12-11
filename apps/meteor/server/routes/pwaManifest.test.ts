import assert from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import { Hono } from 'hono';

const httpApp = new Hono<{ Bindings: { incoming: { url: string } } }>();
let siteName: string | undefined;

const request = (url: string) => httpApp.request(url, undefined, { incoming: { url } });

describe('PWA manifest', () => {
	let previousConfig: PropertyDescriptor | undefined;

	before(async () => {
		previousConfig = Object.getOwnPropertyDescriptor(globalThis, '__meteor_runtime_config__');
		Object.assign(globalThis, { __meteor_runtime_config__: { ROOT_URL_PATH_PREFIX: '/chat' } });
		mock.module('../lib/http/httpServer', { exports: { httpApp } });
		mock.module('../settings', { exports: { settings: { get: () => siteName } } });
		await import('./pwaManifest');
	});

	after(() => {
		mock.restoreAll();
		if (previousConfig) {
			Object.defineProperty(globalThis, '__meteor_runtime_config__', previousConfig);
		} else {
			Reflect.deleteProperty(globalThis, '__meteor_runtime_config__');
		}
	});

	it('serves the current workspace name and keeps URLs within the workspace prefix', async () => {
		siteName = 'Research & Development';
		const url = 'https://example.test/chat/images/manifest.json';
		const response = await request('/chat/images/manifest.json');
		assert.equal(response.status, 200);
		assert.match(response.headers.get('content-type') ?? '', /^application\/manifest\+json/);
		assert.equal(response.headers.get('cache-control'), 'no-cache');
		const manifest = await response.json();
		assert.equal(manifest.name, siteName);
		assert.equal(manifest.short_name, siteName);
		assert.equal(new URL(manifest.start_url, url).pathname, '/chat/home');
		assert.deepEqual(
			manifest.icons.map(({ src }: { src: string }) => new URL(src, url).pathname),
			['/chat/assets/favicon_192.png', '/chat/assets/favicon_512.png'],
		);
	});

	it('falls back to the default name when the setting is blank', async () => {
		siteName = '  ';
		const response = await request('/chat/images/manifest.json');
		assert.equal((await response.json()).name, 'Rocket.Chat');
	});

	it('leaves other image paths to the usual static handler', async () => {
		assert.equal((await request('/chat/images/logo/favicon-32x32.png')).status, 404);
	});
});
