import { after, before, describe, it } from 'node:test';

import { expect } from 'chai';

import { getCredentials, request } from '../../data/api-data';
import { updateSetting } from '../../data/permissions.helper';

const getPageRuntimeConfig = () =>
	request
		.get('/')
		.expect(200)
		.expect('Content-Type', 'text/html; charset=utf-8')
		.then((res) => {
			const block = res.text.match(/<script type="application\/json" id="rc-runtime-config">(.*?)<\/script>/);
			expect(block).to.not.be.null;
			return JSON.parse(block?.[1] ?? '{}');
		});

describe('[Runtime config]', () => {
	before((_t, done) => getCredentials(done));
	after(async () => {
		await updateSetting('Site_Url', 'http://localhost:3000');
	});

	it('should carry the runtime config inline as data, with no script to load', async () => {
		const config = await getPageRuntimeConfig();
		expect(config.ROOT_URL).to.include('http://localhost:3000');
		await request.get('/meteor_runtime_config.js').expect((res) => expect(res.headers['content-type']).to.not.include('javascript'));
	});

	it('should follow Site_Url', async () => {
		await updateSetting('Site_Url', 'http://new-url:3000');
		expect((await getPageRuntimeConfig()).ROOT_URL).to.include('http://new-url:3000');
	});
});
