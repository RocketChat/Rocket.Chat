import { after, before, describe, it, mock } from 'node:test';

import { expect } from 'chai';

let replaceMentionedUsernamesWithFullNames: typeof import('./index').replaceMentionedUsernamesWithFullNames;

describe('replaceMentionedUsernamesWithFullNames', () => {
	before(async () => {
		mock.module('../../../settings', { exports: { settings: { get: () => undefined } } });
		mock.module('../../callbacks', { exports: { callbacks: { run: (_hook: string, value: unknown) => value } } });
		mock.module('../../i18n', { exports: { i18n: { t: (key: string) => key } } });
		({ replaceMentionedUsernamesWithFullNames } = await import('./index'));
	});

	after(() => mock.restoreAll());

	it('should replace each mentioned username with the full name', () => {
		const mentions = [
			{ _id: '1', username: 'ana', name: 'Ana Lee' },
			{ _id: '2', username: 'bob', name: 'Bob Ray' },
		];

		expect(replaceMentionedUsernamesWithFullNames('hi @ana and @bob, @ana', mentions)).to.equal('hi Ana Lee and Bob Ray, Ana Lee');
	});

	it('should keep the username when the mention has no name', () => {
		expect(replaceMentionedUsernamesWithFullNames('hi @ana', [{ _id: '1', username: 'ana' }])).to.equal('hi @ana');
	});

	// `$$`, `$&`, `$'` and `` $` `` are special in String.prototype.replace replacements.
	it('should keep `$` sequences in the full name unchanged', () => {
		const name = "Pay$$Day Ca$&h $` $'";

		expect(replaceMentionedUsernamesWithFullNames('hi @ana!', [{ _id: '1', username: 'ana', name }])).to.equal(`hi ${name}!`);
	});
});
