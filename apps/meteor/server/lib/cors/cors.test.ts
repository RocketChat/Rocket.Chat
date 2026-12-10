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

describe('setStaticFilesHeaders', () => {
	before(async () => {
		mock.module(require.resolve('meteor/webapp'), {
			exports: {
				WebApp: { connectHandlers: { use: () => undefined }, categorizeRequest: () => ({}) },
				WebAppInternals: { staticFilesMiddleware: () => undefined, setInlineScriptsAllowed: () => undefined },
			},
		});
		mock.module('../../configuration/configureBoilerplate', { exports: { getWebAppHash: () => undefined } });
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
