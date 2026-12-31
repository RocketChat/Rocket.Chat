import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

const settingsValues: Record<string, string> = {
	Site_Url: 'https://open.rocket.chat/chat/',
	CDN_PREFIX: 'https://cdn.rocket.chat',
};

let getWorkspaceURL: typeof import('./getURL').getWorkspaceURL;

describe('getWorkspaceURL', () => {
	before(async () => {
		mock.module('../rootUrl', { exports: { getRootUrlPathPrefix: () => '/chat' } });
		mock.module('../../settings', { exports: { settings: { get: (key: string) => settingsValues[key] } } });
		({ getWorkspaceURL } = await import('./getURL'));
	});

	after(() => mock.restoreAll());

	it('should return the site URL without a trailing slash', () => {
		expect(getWorkspaceURL()).to.equal('https://open.rocket.chat/chat');
	});

	it('should build an absolute URL under the site URL, ignoring the CDN', () => {
		expect(getWorkspaceURL('reset-password/abc')).to.equal('https://open.rocket.chat/chat/reset-password/abc');
	});
});
