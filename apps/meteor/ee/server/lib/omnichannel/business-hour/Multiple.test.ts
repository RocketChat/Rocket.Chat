import { after, before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const cursor = (docs: unknown[]) => ({ toArray: async () => docs });

const openBusinessHourStub = sinon.stub();
const loggerErrorStub = sinon.stub();

let behavior: any;

describe('[OC] MultipleBusinessHoursBehavior', () => {
	before(async () => {
		mock.module('../../../../../server/lib/omnichannel/business-hour', { exports: { businessHourManager: {} } });
		mock.module('../../../../../server/lib/omnichannel/business-hour/Helper', {
			exports: {
				filterBusinessHoursThatMustBeOpened: async (businessHours: unknown[]) => businessHours,
				filterBusinessHoursThatMustBeOpenedByDay: sinon.stub(),
				makeOnlineAgentsAvailable: sinon.stub(),
				makeAgentsUnavailableBasedOnBusinessHour: sinon.stub().resolves(),
			},
		});
		mock.module('../../../../../server/settings', { exports: { settings: {} } });
		mock.module('../logger', { exports: { bhLogger: { info: sinon.stub(), debug: sinon.stub(), error: loggerErrorStub } } });
		mock.module('./Helper', { exports: { openBusinessHour: openBusinessHourStub, removeBusinessHourByAgentIds: sinon.stub() } });
		mockModel('LivechatBusinessHours', {
			findActiveAndOpenBusinessHoursByDay: async () => [
				{ _id: 'failing', type: 'custom' },
				{ _id: 'slow', type: 'custom' },
			],
		});
		mockModel('LivechatDepartment', { findEnabledByBusinessHourId: () => cursor([]) });
		mockModel('Users', { removeBusinessHoursFromAllUsers: async () => undefined });
		const { MultipleBusinessHoursBehavior } = await import('./Multiple');
		behavior = new MultipleBusinessHoursBehavior();
	});

	after(() => mock.restoreAll());

	it('should wait for every opening on start, even when one fails', async () => {
		let finishOpening!: () => void;
		openBusinessHourStub.onFirstCall().rejects(new Error('fail'));
		openBusinessHourStub.onSecondCall().returns(
			new Promise<void>((resolve) => {
				finishOpening = resolve;
			}),
		);
		let started = false;
		const start = behavior.onStartBusinessHours().then(() => {
			started = true;
		});
		await new Promise((resolve) => setImmediate(resolve));
		expect(openBusinessHourStub.callCount).to.equal(2);
		expect(started).to.be.false;

		finishOpening();
		await start;
		expect(loggerErrorStub.calledOnce).to.be.true;
	});
});
