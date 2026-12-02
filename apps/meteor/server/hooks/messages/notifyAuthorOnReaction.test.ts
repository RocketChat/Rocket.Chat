import { before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const notifyAuthorOnReactionStub = sinon.stub();
const callbacksAddStub = sinon.stub();
const callbacksRemoveStub = sinon.stub();
let watchCallback: (enabled: boolean) => void;

before(async () => {
	mock.module('../../lib/callbacks', {
		exports: { callbacks: { add: callbacksAddStub, remove: callbacksRemoveStub, priority: { LOW: 'low' } } },
	});
	mock.module('../../lib/notifications/reaction/notifyAuthorOnReaction', {
		exports: { notifyAuthorOnReaction: notifyAuthorOnReactionStub },
	});
	mock.module('../../settings', {
		exports: {
			settings: {
				watch: (_key: string, fn: (enabled: boolean) => void) => {
					watchCallback = fn;
				},
			},
		},
	});
	await import('./notifyAuthorOnReaction');
});

describe('notifyAuthorOnReaction hook', () => {
	beforeEach(() => {
		callbacksAddStub.reset();
		callbacksRemoveStub.reset();
	});

	it('registers the hook when Reaction_Notifications_Enabled is on', () => {
		watchCallback(true);
		expect(callbacksAddStub.calledWith('afterSetReaction', notifyAuthorOnReactionStub, 'low', 'notifyAuthorOnReaction')).to.be.true;
	});

	it('removes the hook when Reaction_Notifications_Enabled is off', () => {
		watchCallback(false);
		expect(callbacksRemoveStub.calledWith('afterSetReaction', 'notifyAuthorOnReaction')).to.be.true;
	});
});
