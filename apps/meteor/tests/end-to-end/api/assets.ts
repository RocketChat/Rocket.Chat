import assert from 'node:assert';
import { describe, it } from 'node:test';

import { request } from '../../data/api-data';

describe('assets', () => {
	it('should serve the default file of an asset that has nothing uploaded', async () => {
		const res = await request
			.get('/assets/logo.svg')
			.expect('Content-Type', 'image/svg+xml')
			.expect('Access-Control-Allow-Origin', '*')
			.expect(200);

		assert.match(Buffer.from(res.body).toString(), /^<svg/);

		const cacheVersionCookies = String(res.headers['set-cookie'] ?? '').match(/cache_version=/g) ?? [];
		assert.ok(cacheVersionCookies.length <= 1);
	});

	it('should always have CORS headers for assets', async () => {
		await request.get('/assets/favicon.svg').expect('Content-Type', 'image/svg+xml').expect('Access-Control-Allow-Origin', '*').expect(200);

		await request
			.get('/fonts/rocketchat.woff2')
			.expect('Content-Type', 'font/woff2')
			.expect('Access-Control-Allow-Origin', '*')
			.expect(200);
	});
});
