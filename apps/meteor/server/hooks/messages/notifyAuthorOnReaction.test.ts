import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const notifyAuthorOnReactionStub = sinon.stub();
const callbacksAddStub = sinon.stub();
const callbacksRemoveStub = sinon.stub();
let watchCallback: (enabled: boolean) => void;
let watchedKey: string;

describe('notifyAuthorOnReaction hook', () => {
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
					watch: (key: string, fn: (enabled: boolean) => void) => {
						watchedKey = key;
						watchCallback = fn;
					},
				},
			},
		});
		await import('./notifyAuthorOnReaction');
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		callbacksAddStub.reset();
		callbacksRemoveStub.reset();
	});

	it('watches the Reaction_Notifications_Enabled setting', () => {
		expect(watchedKey).to.equal('Reaction_Notifications_Enabled');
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
