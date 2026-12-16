import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const bugsnag = { start: sinon.stub(), notify: sinon.stub(), isStarted: sinon.stub() };
const meteorDebugMock = sinon.stub();
const Meteor: { _debug: (...args: unknown[]) => void } = { _debug: meteorDebugMock };
let watchApiKey: (value: string) => void;

describe('bugsnag', () => {
	let notifyBugsnag: (message: string, stack: unknown) => void;

	before(async () => {
		mock.module('@bugsnag/js', { exports: { default: bugsnag } });
		mock.module('@rocket.chat/logger', { exports: { Logger: class {} } });
		mock.module(require.resolve('meteor/meteor'), { exports: { Meteor } });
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
		meteorDebugMock.reset();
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

		expect(bugsnag.notify.calledOnce).to.be.true;
		const [notified] = bugsnag.notify.firstCall.args;
		expect(notified).to.be.an.instanceOf(Error);
		expect(notified.message).to.equal('Exception in callback at someFunction (file.js:1:1)');
		expect(notified.stack).to.equal('at someFunction (file.js:1:1)');
	});

	it("should keep reporting Meteor's own errors once an API key is set", () => {
		watchApiKey('api-key');
		const err = new Error('oplog failure');

		Meteor._debug('Exception in oplog', err);

		expect(bugsnag.start.calledOnce).to.be.true;
		expect(bugsnag.start.firstCall.args[0]).to.include({ apiKey: 'api-key', appVersion: '9.9.9' });
		expect(bugsnag.notify.calledOnce).to.be.true;
		expect(bugsnag.notify.firstCall.args[0]).to.equal(err);
		expect(meteorDebugMock.calledOnceWithExactly('Exception in oplog', err)).to.be.true;
	});
});
