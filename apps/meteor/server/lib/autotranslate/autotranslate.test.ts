import { afterEach, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

describe('TranslationProviderRegistry', () => {
	let TranslationProviderRegistry: any;
	let addStub: sinon.SinonStub;
	let removeStub: sinon.SinonStub;

	const message = { _id: 'msg1', rid: 'room1', msg: 'hello' } as IMessage;
	const room = { _id: 'room1' } as IRoom;

	const makeProvider = (name: string) => ({
		_getProviderMetadata: () => ({ name }),
		translateMessage: sinon.stub().resolves({ ...message, translations: { [name]: 'translated' } }),
	});

	const getRegisteredCallback = () => addStub.firstCall.args[1];

	beforeEach(() => {
		addStub = sinon.stub();
		removeStub = sinon.stub();

		mock.module('../../settings', { exports: { settings: { watch: sinon.stub(), get: sinon.stub() } } });
		mock.module('../callbacks', { exports: { callbacks: { add: addStub, remove: removeStub, priority: { MEDIUM: 2 } } } });
		mock.module('../messaging/markdown', { exports: { Markdown: {} } });
		mock.module('../notifyListener', { exports: { notifyOnMessageChange: sinon.stub() } });
		delete require.cache[require.resolve('./autotranslate')];
		// oxlint-disable-next-line @typescript-eslint/no-require-imports
		({ TranslationProviderRegistry } = require('./autotranslate'));
		mock.restoreAll();
	});

	afterEach(() => mock.restoreAll());

	it('should remove the afterSaveMessage callback and not register a new one when disabled', () => {
		TranslationProviderRegistry.setEnable(false);

		expect(removeStub.calledOnceWith('afterSaveMessage', 'autotranslate')).to.be.true;
		expect(addStub.called).to.be.false;
	});

	it('should register the afterSaveMessage callback when enabled', () => {
		TranslationProviderRegistry.setEnable(true);

		expect(addStub.calledOnce).to.be.true;
		expect(addStub.firstCall.args[0]).to.equal('afterSaveMessage');
		expect(addStub.firstCall.args[3]).to.equal('autotranslate');
	});

	it('should translate with the newly selected provider after switching providers while enabled', async () => {
		const providerA = makeProvider('a');
		const providerB = makeProvider('b');
		TranslationProviderRegistry.registerProvider(providerA);
		TranslationProviderRegistry.registerProvider(providerB);

		TranslationProviderRegistry.setCurrentProvider('a');
		TranslationProviderRegistry.setEnable(true);

		const callback = getRegisteredCallback();

		await callback(message, { room });
		expect(providerA.translateMessage.calledOnce).to.be.true;

		TranslationProviderRegistry.setCurrentProvider('b');

		await callback(message, { room });
		expect(providerB.translateMessage.calledOnce).to.be.true;
		expect(providerA.translateMessage.calledOnce).to.be.true;
	});

	it('should resolve null when no provider is active, letting the callback chain keep the original message', async () => {
		TranslationProviderRegistry.setCurrentProvider('missing');
		TranslationProviderRegistry.setEnable(true);

		const result = await getRegisteredCallback()(message, { room });

		expect(result).to.be.null;
	});
});

describe('AutoTranslate.tokenizeMentions', () => {
	let AutoTranslate: any;
	let provider: any;

	beforeEach(() => {
		mock.module('../../settings', { exports: { settings: { watch: sinon.stub(), get: sinon.stub() } } });
		mock.module('../callbacks', { exports: { callbacks: { add: sinon.stub(), remove: sinon.stub(), priority: { MEDIUM: 2 } } } });
		mock.module('../messaging/markdown', { exports: { Markdown: {} } });
		mock.module('../notifyListener', { exports: { notifyOnMessageChange: sinon.stub() } });
		delete require.cache[require.resolve('./autotranslate')];
		// oxlint-disable-next-line @typescript-eslint/no-require-imports
		({ AutoTranslate } = require('./autotranslate'));
		mock.restoreAll();

		class TestAutoTranslate extends AutoTranslate {
			_getProviderMetadata() {
				return { name: 'test', displayName: 'Test' };
			}

			async _translateMessage() {
				return {};
			}

			async _translateAttachmentDescriptions() {
				return {};
			}
		}

		provider = new TestAutoTranslate();
	});

	afterEach(() => mock.restoreAll());

	it('should not treat dots in usernames or channel names as regex wildcards', () => {
		const msg = {
			_id: 'msg1',
			rid: 'room1',
			msg: 'Hello @john.doe and @johnXdoe in #dev.ops and #devXops',
			mentions: [{ _id: 'u1', username: 'john.doe' }],
			channels: [{ _id: 'c1', name: 'dev.ops' }],
			tokens: [],
		} as unknown as IMessage;

		const tokenized = provider.tokenizeMentions(msg);

		expect(tokenized.msg).to.equal('Hello <i class=notranslate>{0}</i> and @johnXdoe in <i class=notranslate>{1}</i> and #devXops');
		expect(tokenized.tokens).to.deep.equal([
			{ token: '<i class=notranslate>{0}</i>', text: '@john.doe' },
			{ token: '<i class=notranslate>{1}</i>', text: '#dev.ops' },
		]);
	});

	it('should safely tokenize usernames and channel names containing regex metacharacters', () => {
		const msg = {
			_id: 'msg2',
			rid: 'room1',
			msg: 'Ping @john+doe and @user[1] in #room(1)',
			mentions: [
				{ _id: 'u1', username: 'john+doe' },
				{ _id: 'u2', username: 'user[1]' },
			],
			channels: [{ _id: 'c1', name: 'room(1)' }],
			tokens: [],
		} as unknown as IMessage;

		const tokenized = provider.tokenizeMentions(msg);

		expect(tokenized.msg).to.equal('Ping <i class=notranslate>{0}</i> and <i class=notranslate>{1}</i> in <i class=notranslate>{2}</i>');
		expect(tokenized.tokens).to.deep.equal([
			{ token: '<i class=notranslate>{0}</i>', text: '@john+doe' },
			{ token: '<i class=notranslate>{1}</i>', text: '@user[1]' },
			{ token: '<i class=notranslate>{2}</i>', text: '#room(1)' },
		]);
	});
});
