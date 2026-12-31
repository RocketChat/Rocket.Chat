import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const serverFetch = sinon.stub();

let AppHttpBridge: any;

describe('AppHttpBridge.call', () => {
	let bridge: any;

	before(async () => {
		mock.module('@rocket.chat/apps/dist/server/bridges/HttpBridge', { exports: { HttpBridge: class {} } });
		mock.module('@rocket.chat/server-fetch', { exports: { serverFetch } });
		mock.module('../../../settings', { exports: { settings: { get: () => '' } } });
		({ AppHttpBridge } = await import('./http'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		serverFetch.reset();
		serverFetch.callsFake(async () => new Response('{}', { headers: { 'content-type': 'application/json' } }));
		bridge = new AppHttpBridge({ debugLog: () => undefined });
	});

	const call = async (method: string, request: Record<string, unknown>, requestUrl = 'https://example.com/search') => {
		await bridge.call({ appId: 'app-id', method, url: requestUrl, request });
		const [url, options] = serverFetch.firstCall.args;
		return { url, body: options.body };
	};

	it('sends the params of a GET request in the query string', async () => {
		const { url } = await call('get', { params: { q: 'hello', page: '1' } });

		expect(url).to.equal('https://example.com/search?q=hello&page=1');
	});

	it('keeps empty params in the query string of a GET request', async () => {
		const { url } = await call('get', { params: { q: '', page: '1' } });

		expect(url).to.equal('https://example.com/search?q=&page=1');
	});

	it('keeps empty params in the query string of a POST request that has content', async () => {
		const { url } = await call('post', { content: 'body', params: { q: '', page: '1' } });

		expect(url).to.equal('https://example.com/search?q=&page=1');
	});

	it('sends the query option of a request in the query string', async () => {
		const { url } = await call('get', { query: 'q=hello&page=1' });

		expect(url).to.equal('https://example.com/search?q=hello&page=1');
	});

	it('replaces the query string of the URL with the query option', async () => {
		const { url } = await call('get', { query: 'page=2' }, 'https://example.com/search?q=hello&page=1');

		expect(url).to.equal('https://example.com/search?page=2');
	});

	it('keeps the query string of the URL when there is no query option', async () => {
		const { url } = await call('get', { params: { page: '1' } }, 'https://example.com/search?q=hello');

		expect(url).to.equal('https://example.com/search?q=hello&page=1');
	});

	it('adds the params after the query option', async () => {
		const { url } = await call('get', { query: 'q=hello', params: { page: '1' } });

		expect(url).to.equal('https://example.com/search?q=hello&page=1');
	});

	it('sends the query option in the URL and the params in the body of a POST request without content', async () => {
		const { url, body } = await call('post', { query: 'q=hello', params: { page: '1' } });

		expect(url).to.equal('https://example.com/search?q=hello');
		expect(body).to.equal('page=1');
	});

	it('leaves undefined and null params out of the query string', async () => {
		const { url } = await call('get', { params: { q: undefined, sort: null, page: '1' } });

		expect(url).to.equal('https://example.com/search?page=1');
	});

	it('keeps empty params in the form body of a POST request without content', async () => {
		const { url, body } = await call('post', { params: { q: '', page: '1' } });

		expect(url).to.equal('https://example.com/search');
		expect(body).to.equal('q=&page=1');
	});
});
