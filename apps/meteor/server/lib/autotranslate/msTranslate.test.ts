import { before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

const fetchStub = sinon.stub();

let provider: any;

before(async () => {
	mock.module('@rocket.chat/server-fetch', { exports: { serverFetch: fetchStub } });
	mock.module('../../settings', { exports: { settings: { watch: sinon.stub(), get: sinon.stub() } } });
	mock.module('../callbacks', { exports: { callbacks: { add: sinon.stub(), remove: sinon.stub(), priority: { MEDIUM: 2 } } } });
	mock.module('../i18n', { exports: { i18n: { t: (key: string) => key } } });
	mock.module('../messaging/markdown', { exports: { Markdown: {} } });
	mock.module('../notifyListener', { exports: { notifyOnMessageChange: sinon.stub() } });
	mock.module('./logger', { exports: { msLogger: { error: sinon.stub() } } });

	const { TranslationProviderRegistry } = await import('./autotranslate');
	await import('./msTranslate');
	provider = TranslationProviderRegistry.getProviders()[0];
});

describe('MsAutoTranslate', () => {
	beforeEach(() => {
		fetchStub.reset();
	});

	const answerWith = (...lines: Record<string, string>[]) =>
		fetchStub.resolves({
			ok: true,
			status: 200,
			json: async () => lines.map((line) => ({ translations: Object.entries(line).map(([to, text]) => ({ to, text })) })),
		});

	const tokenizeMentions = (msg: string): IMessage =>
		provider.tokenizeMentions({ msg, tokens: [], mentions: [{ _id: 'john', username: 'john' }], channels: [{ _id: 'dev', name: 'dev' }] });

	it('should restore the mentions of the message in every language', async () => {
		const message = tokenizeMentions('Hello @john\nsee #dev');
		const [greeting, reference] = message.msg.split('\n');

		answerWith(
			{ de: greeting.replace('Hello', 'Hallo'), pt: greeting.replace('Hello', 'Olá') },
			{ de: reference.replace('see', 'siehe'), pt: reference.replace('see', 'veja') },
		);

		expect(await provider._translateMessage(message, ['de', 'pt'])).to.deep.equal({
			de: 'Hallo @john\nsiehe #dev',
			pt: 'Olá @john\nveja #dev',
		});
	});

	it('should return the translation of a message that has nothing to restore', async () => {
		answerWith({ de: 'Hallo' });

		expect(await provider._translateMessage({ msg: 'Hello' }, ['de'])).to.deep.equal({ de: 'Hallo' });
	});

	it('should return no translations when the request fails', async () => {
		fetchStub.resolves({ ok: false, statusText: 'Unauthorized' });

		expect(await provider._translateMessage({ msg: 'Hello' }, ['de'])).to.deep.equal({});
	});
});
