import { after, before, describe, it, mock } from 'node:test';

import type { Root } from '@rocket.chat/message-parser';
import { expect } from 'chai';

let parseUrlsInMessage: typeof import('./parseUrlsInMessage').parseUrlsInMessage;

const link = (src: string) => ({
	type: 'LINK',
	value: { src: { type: 'PLAIN_TEXT', value: src }, label: [{ type: 'PLAIN_TEXT', value: src }] },
});

const message = (...urls: string[]) => ({ msg: urls.join(' '), md: [{ type: 'PARAGRAPH', value: urls.map(link) }] as unknown as Root });

const pr = 'https://github.com/RocketChat/Rocket.Chat/pull/1';
const docs = 'https://docs.rocket.chat';
const other = 'https://example.com';

describe('parseUrlsInMessage', () => {
	before(async () => {
		mock.module('../../settings', { exports: { settings: { get: () => 'https://open.rocket.chat' } } });
		({ parseUrlsInMessage } = await import('./parseUrlsInMessage'));
	});

	after(() => mock.restoreAll());

	it('marks only the URLs listed in ignoredPreviewUrls', () => {
		expect(parseUrlsInMessage(message(pr, docs), undefined, [pr])).to.deep.equal([
			{ url: pr, meta: {}, ignoreParse: true },
			{ url: docs, meta: {} },
		]);
	});

	it('marks nothing when no list is given', () => {
		expect(parseUrlsInMessage(message(pr, docs))).to.deep.equal([
			{ url: pr, meta: {} },
			{ url: docs, meta: {} },
		]);
	});

	it('ignores a URL that is listed or that is outside previewUrls', () => {
		expect(parseUrlsInMessage(message(pr, docs, other), [pr, docs], [pr])).to.deep.equal([
			{ url: pr, meta: {}, ignoreParse: true },
			{ url: docs, meta: {} },
			{ url: other, meta: {}, ignoreParse: true },
		]);
	});
});
