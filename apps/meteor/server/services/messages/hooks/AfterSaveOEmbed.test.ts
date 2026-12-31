import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { expect } from 'chai';

describe('OEmbed URL previews', () => {
	const valid = 'https://example.org/article';
	const second = 'https://example.org/other';
	const invalid = 'https://example.org:99999/article';
	const setUrlsById = mock.fn(async () => undefined);
	const findOneById = mock.fn(async (url: string) => (url === invalid ? undefined : { data: { meta: { title: url } } }));
	let OEmbed: typeof import('./AfterSaveOEmbed').OEmbed;

	before(async () => {
		mock.module('@rocket.chat/models', { exports: { Messages: { setUrlsById }, OEmbedCache: { findOneById } } });
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					debug = mock.fn();
				},
			},
		});
		mock.module('@rocket.chat/server-fetch', { exports: { serverFetch: mock.fn() } });
		mock.module('../../../../rocketchat.info', { exports: { Info: { version: '0.0.0' } } });
		mock.module('../../../settings', {
			exports: { settings: { get: (key: 'API_Embed' | 'Site_Url') => ({ API_Embed: true, Site_Url: 'https://chat.example.org' })[key] } },
		});
		mock.module('../lib/oembed/providers', { exports: { beforeGetUrlContent: mock.fn(), afterParseUrlContent: mock.fn() } });
		({ OEmbed } = await import('./AfterSaveOEmbed'));
	});

	beforeEach(() => {
		setUrlsById.mock.resetCalls();
		findOneById.mock.resetCalls();
	});

	after(() => mock.restoreAll());

	it('saves previews on both sides of a malformed link in message order', async () => {
		const urls = [valid, invalid, second].map((url) => ({ url, meta: {} }));
		await OEmbed.rocketUrlParser({ _id: 'message', urls } as IMessage);

		expect(setUrlsById.mock.callCount()).to.equal(1);
		expect(setUrlsById.mock.calls[0].arguments).to.deep.equal([
			'message',
			[
				{ url: valid, meta: { title: valid } },
				{ url: invalid, meta: {} },
				{ url: second, meta: { title: second } },
			],
		]);
		expect(findOneById.mock.calls.map(({ arguments: args }) => args)).to.deep.equal([[valid], [second]]);
	});

	it('returns an empty preview for malformed or unsupported URLs', async () => {
		for (const url of ['https://', 'http://[bad-host', 'ftp://example.org/file', '/relative']) {
			expect(await OEmbed.parseUrl(url)).to.deep.equal({ urlPreview: { url, meta: {} }, foundMeta: false });
		}
		expect(findOneById.mock.callCount()).to.equal(0);
	});

	it('propagates cache errors for valid links', async () => {
		const error = new Error('cache unavailable');
		findOneById.mock.mockImplementationOnce(async () => {
			throw error;
		});
		await expect(OEmbed.parseUrl(valid)).to.be.rejectedWith(error);
	});

	it('does not save a message with only malformed links', async () => {
		await OEmbed.rocketUrlParser({ _id: 'message', urls: [{ url: invalid, meta: {} }] } as IMessage);
		expect(setUrlsById.mock.callCount()).to.equal(0);
		expect(findOneById.mock.callCount()).to.equal(0);
	});
});
