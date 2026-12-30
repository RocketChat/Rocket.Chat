import { after, before, describe, it, mock } from 'node:test';

import { Logger } from '@rocket.chat/logger';
import sinon from 'sinon';

const reportException = sinon.stub();

describe('login context', () => {
	let onError: typeof import('./loginContext').onError;

	before(async () => {
		mock.module('../../error-handler/reportException', { exports: { reportException } });
		mock.module('../../../settings', { exports: { settings: { get: () => undefined } } });
		({ onError } = await import('./loginContext'));
	});

	after(() => {
		mock.restoreAll();
		sinon.restore();
	});

	it("logs errors and reports them through the app's exception reporting", () => {
		const err = new Error('boom');
		const logError = sinon.stub(Logger.prototype, 'error');

		onError('Exception in onLogin callback', err);

		sinon.assert.calledOnceWithExactly(logError, { msg: 'Exception in onLogin callback', err });
		sinon.assert.calledOnceWithExactly(reportException, 'Exception in onLogin callback', err);
	});
});
