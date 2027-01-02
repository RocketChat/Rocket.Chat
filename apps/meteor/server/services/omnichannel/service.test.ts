import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

let running = false;

const queue = {
	shouldStart: async () => {
		running = true;
	},
	stop: async () => {
		running = false;
	},
	isRunning: () => running,
};

const limitReachedCallbacks: (() => Promise<void>)[] = [];

const License = {
	onLimitReached: (_limit: string, cb: () => Promise<void>) => limitReachedCallbacks.push(cb),
	onValidateLicense: sinon.stub(),
	onInvalidateLicense: sinon.stub(),
	shouldPreventAction: sinon.stub(),
};

let service: any;

describe('Omnichannel service', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { ServiceClassInternal: class {} } });
		mock.module('@rocket.chat/license', { exports: { License } });
		mock.module('../../lib/omnichannel/omni-users', { exports: { notifyAgentStatusChanged: sinon.stub() } });
		mock.module('../../lib/omnichannel/RoutingManager', { exports: { RoutingManager: { isMethodSet: sinon.stub().returns(true) } } });
		mock.module('../../settings', { exports: { settings: { watchMultiple: (_ids: string[], cb: () => void) => cb() } } });
		mock.module('./queue', {
			exports: {
				OmnichannelQueue: function OmnichannelQueue() {
					return queue;
				},
			},
		});
		const { OmnichannelService } = await import('./service');

		service = new OmnichannelService();
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		running = false;
		limitReachedCallbacks.length = 0;
	});

	// Nothing reports that the limit was lifted, so a queue stopped here would stay stopped
	it('should keep the queue running when the monthly active contacts limit is reached', async () => {
		await service.started();
		expect(queue.isRunning()).to.be.true;

		await Promise.all(limitReachedCallbacks.map((cb) => cb()));

		expect(queue.isRunning()).to.be.true;
	});
});
