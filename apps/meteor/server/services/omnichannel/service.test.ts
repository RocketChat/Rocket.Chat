import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

const queue = { shouldStart: sinon.stub(), start: sinon.stub(), stop: sinon.stub(), isRunning: sinon.stub() };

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
		mock.module('../../settings', { exports: { settings: { watchMultiple: sinon.stub() } } });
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
		queue.stop.reset();
		queue.isRunning.returns(true);
	});

	// Nothing reports that the limit was lifted, so a queue stopped here would stay stopped
	it('should keep the queue running when the monthly active contacts limit is reached', async () => {
		await service.started();
		await Promise.all(limitReachedCallbacks.map((cb) => cb()));

		expect(queue.stop.called).to.be.false;
	});
});
