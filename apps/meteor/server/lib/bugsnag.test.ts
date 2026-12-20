import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const bugsnag = { start: sinon.stub(), notify: sinon.stub(), isStarted: sinon.stub() };
let watchApiKey: (value: string) => void;

describe('bugsnag', () => {
	let notifyBugsnag: (message: string, stack: unknown) => void;

	before(async () => {
		mock.module('@bugsnag/js', { exports: { default: bugsnag } });
		mock.module('@rocket.chat/logger', { exports: { Logger: class {} } });
		mock.module('../../rocketchat.info', { exports: { Info: { version: '9.9.9' } } });
		mock.module('../settings', {
			exports: {
				settings: {
					watch: (_id: string, callback: (value: string) => void) => {
						watchApiKey = callback;
					},
				},
			},
		});
		({ notifyBugsnag } = await import('./bugsnag'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		bugsnag.start.reset();
		bugsnag.notify.reset();
		bugsnag.isStarted.reset();
		bugsnag.isStarted.returns(true);
	});

	it('should start Bugsnag with the API key and the release once a key is set', () => {
		watchApiKey('');
		expect(bugsnag.start.called).to.be.false;

		watchApiKey('api-key');

		expect(bugsnag.start.calledOnce).to.be.true;
		expect(bugsnag.start.firstCall.args[0]).to.include({ apiKey: 'api-key', appVersion: '9.9.9' });
	});

	it('should notify nothing while Bugsnag is not started', () => {
		bugsnag.isStarted.returns(false);

		notifyBugsnag('Exception while invoking method loadHistory', new Error('boom'));

		expect(bugsnag.notify.called).to.be.false;
	});

	it('should notify an error with the message as its context', () => {
		const err = new Error('boom');

		notifyBugsnag('Exception while invoking method loadHistory', err);

		expect(bugsnag.notify.calledOnce).to.be.true;
		const [notified, onError] = bugsnag.notify.firstCall.args;
		expect(notified).to.equal(err);
		const event = { context: undefined };
		onError(event);
		expect(event.context).to.equal('Exception while invoking method loadHistory');
	});

	it('should notify a new error built from the message and a string stack', () => {
		notifyBugsnag('Exception in callback', 'at someFunction (file.js:1:1)');

		const [notified] = bugsnag.notify.firstCall.args;
		expect(notified).to.be.an.instanceOf(Error);
		expect(notified.message).to.equal('Exception in callback at someFunction (file.js:1:1)');
		expect(notified.stack).to.equal('at someFunction (file.js:1:1)');
	});

	it('should notify a new error with only the message for any other thrown value', () => {
		notifyBugsnag('Exception while invoking method saveSettings', { reason: 'unexpected' });

		const [notified] = bugsnag.notify.firstCall.args;
		expect(notified).to.be.an.instanceOf(Error);
		expect(notified.message).to.equal('Exception while invoking method saveSettings');
	});
});
