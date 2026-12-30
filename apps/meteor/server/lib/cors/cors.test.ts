import type { IncomingMessage, ServerResponse } from 'node:http';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

let cors: typeof import('./cors');

const respond = (cookie?: string) => {
	const headers = new Map<string, string | string[]>();
	const res = {
		setHeader: (name: string, value: string) => headers.set(name.toLowerCase(), value),
		appendHeader: (name: string, value: string) => {
			const previous = headers.get(name.toLowerCase());
			headers.set(name.toLowerCase(), previous === undefined ? [value] : [previous].flat().concat(value));
		},
	};
	cors.setStaticFilesHeaders({ headers: cookie ? { cookie } : {} } as IncomingMessage, res as unknown as ServerResponse);
	return Object.fromEntries(headers);
};

describe('forceSsl', () => {
	const redirectOf = async (headers: IncomingMessage['headers']) => {
		const redirect = mock.fn();
		const context = { env: { incoming: { url: '/home?x=1', headers, socket: { remoteAddress: '10.0.0.1' } } }, redirect };
		await cors.forceSsl(context as any, async () => undefined);
		return redirect.mock.calls[0].arguments;
	};

	before(async () => {
		mock.module('../../settings', { exports: { settings: { get: (key: string) => key === 'Force_SSL' } } });
		mock.module('../utils/getURL', { exports: { getWorkspaceURL: () => 'http://chat.example.com:3000/prefix' } });
		cors = await import('./cors');
	});

	after(() => mock.restoreAll());

	for (const [name, headers, location] of [
		['the requested host', { host: 'other.example.com:8080' }, 'https://other.example.com/home?x=1'],
		['the workspace host when the request names none', {}, 'https://chat.example.com/home?x=1'],
	] as const) {
		it(`should redirect an insecure request to ${name}, without its port`, async () => {
			expect(await redirectOf(headers)).to.deep.equal([location, 302]);
		});
	}
});

describe('setStaticFilesHeaders', () => {
	before(async () => {
		mock.module('../../settings', { exports: { settings: { get: () => undefined } } });
		mock.module('../utils/getURL', { exports: { getWorkspaceURL: () => 'http://localhost' } });
		cors = await import('./cors');
	});

	after(() => mock.restoreAll());

	beforeEach(() => cors.setCachingVersion(''));

	it('should let any origin read the answer', () => {
		expect(respond()).to.deep.equal({ 'access-control-allow-origin': '*' });
	});

	it('should leave the client cache alone while no caching version is forced', () => {
		expect(respond('cache_version=old')).to.not.have.any.keys('set-cookie', 'clear-site-data');
	});

	it('should tell a client without the forced caching version to clear its cache, with the version encoded as Express did', () => {
		cors.setCachingVersion(' v1+a=b ');

		for (const cookie of [undefined, 'cache_version=old', 'other=v1%2Ba%3Db']) {
			expect(respond(cookie), String(cookie)).to.deep.equal({
				'access-control-allow-origin': '*',
				'set-cookie': ['cache_version=v1%2Ba%3Db; Path=/'],
				'clear-site-data': '"cache"',
			});
		}
	});

	it('should leave the cache of a client that has the forced caching version', () => {
		cors.setCachingVersion('v1+a=b');

		expect(respond('a=1; cache_version=v1%2Ba%3Db')).to.deep.equal({ 'access-control-allow-origin': '*' });
	});
});
