/* oxlint-disable @typescript-eslint/no-empty-function */
import { after, afterEach, before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const findActiveBusinessHoursStub = sinon.stub().returns([]);
const LivechatBusinessHoursStub = {
	findActiveBusinessHours: findActiveBusinessHoursStub,
};
const saveBusinessHourStub = sinon.stub();
const loggerStub = sinon.stub();

let BusinessHourManager: any;

const cronAddStub = sinon.stub();
const cronRemoveStub = sinon.stub();

describe('[OC] BusinessHourManager', () => {
	before(async () => {
		mock.module('../../../settings', { exports: {} });
		mock.module('../../callbacks', { exports: {} });
		mock.module('../logger', { exports: { businessHourLogger: { error: loggerStub } } });
		({ BusinessHourManager } = await import('./BusinessHourManager'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('LivechatBusinessHours', LivechatBusinessHoursStub);
	});

	afterEach(() => sinon.restore());
	describe('hasDaylightSavingTimeChanged()', () => {
		let manager: any;

		before(() => {
			manager = new BusinessHourManager({} as any);
		});

		afterEach(() => clock.restore());

		let clock: sinon.SinonFakeTimers;
		const setNow = (now: string) => {
			clock = sinon.useFakeTimers({ now: new Date(now), toFake: ['Date'] });
		};

		it('should return false when the stored offset is the current one', () => {
			setNow('2026-01-15T12:00:00Z');
			expect(manager.hasDaylightSavingTimeChanged({ name: 'America/New_York', utc: '-05:00' })).to.be.false;
		});

		it('should return true when daylight saving time started after the offset was stored', () => {
			setNow('2026-07-15T12:00:00Z');
			expect(manager.hasDaylightSavingTimeChanged({ name: 'America/New_York', utc: '-05:00' })).to.be.true;
		});

		it('should return true when daylight saving time ended after the offset was stored', () => {
			setNow('2026-01-15T12:00:00Z');
			expect(manager.hasDaylightSavingTimeChanged({ name: 'America/New_York', utc: '-04:00' })).to.be.true;
		});

		it('should return false all year long in a time zone without daylight saving time', () => {
			setNow('2026-07-15T12:00:00Z');
			expect(manager.hasDaylightSavingTimeChanged({ name: 'Asia/Kolkata', utc: '+05:30' })).to.be.false;
		});
	});

	describe('startDaylightSavingTimeVerifier()', () => {
		const cronStub = {
			add: cronAddStub,
			remove: cronRemoveStub,
		};
		let manager: any;

		before(() => {
			manager = new BusinessHourManager(cronStub);
			manager.registerBusinessHourBehavior({
				onStartBusinessHours: () => {},
				onDisableBusinessHours: () => {},
			});
		});

		afterEach(() => {
			sinon.restore();
			loggerStub.resetHistory();
		});

		it('should call the verifier when the manager starts', async () => {
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'setupCallbacks');
			sinon.stub(manager, 'cleanupDisabledDepartmentReferences');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier');
			await manager.startManager();
			expect(manager.startDaylightSavingTimeVerifier.called).to.be.true;
		});

		it('should register the cron job for the DST verifier when the manager starts', async () => {
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'setupCallbacks');
			sinon.stub(manager, 'cleanupDisabledDepartmentReferences');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier');
			await manager.startManager();
			expect(cronAddStub.called).to.be.true;
		});

		it('should remove the cron job for the DST verifier when the manager stops', async () => {
			sinon.stub(manager, 'removeCronJobs');
			sinon.stub(manager, 'clearCronJobsCache');
			sinon.stub(manager, 'removeCallbacks');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier');
			await manager.stopManager();
			expect(cronRemoveStub.called).to.be.true;
		});

		it('should remove and add back the cron job for the DST verifier when the manager restarts', async () => {
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'setupCallbacks');
			sinon.stub(manager, 'cleanupDisabledDepartmentReferences');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier');
			sinon.stub(manager, 'removeCronJobs');
			sinon.stub(manager, 'clearCronJobsCache');
			sinon.stub(manager, 'removeCallbacks');
			await manager.restartManager();
			expect(cronRemoveStub.called).to.be.true;
			expect(cronAddStub.called).to.be.true;
		});

		it('should NOT save business hours when there is no active business hours', async () => {
			sinon.stub(manager, 'getBusinessHourType').returns({ saveBusinessHour: saveBusinessHourStub });
			findActiveBusinessHoursStub.resolves([]);
			await manager.startDaylightSavingTimeVerifier();
			expect(saveBusinessHourStub.called).to.be.false;
		});

		it('should NOT save business hours when there is no timezone with DST changes', async () => {
			sinon.stub(manager, 'getBusinessHourType').returns({ saveBusinessHour: saveBusinessHourStub });
			sinon.stub(manager, 'hasDaylightSavingTimeChanged').returns(false);
			findActiveBusinessHoursStub.resolves([{ timezone: 'test' }]);
			await manager.startDaylightSavingTimeVerifier();
			expect(saveBusinessHourStub.called).to.be.false;
		});

		it('should save business hours AND recreate the cron jobs for the work hours when there is a timezone with DST changes', async () => {
			sinon.stub(manager, 'getBusinessHourType').returns({ saveBusinessHour: saveBusinessHourStub });
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'hasDaylightSavingTimeChanged').returns(true);
			findActiveBusinessHoursStub.resolves([
				{ timezone: { name: 'timezoneName' }, workHours: [{ start: { time: 'startTime' }, finish: { time: 'finishTime' } }] },
			]);
			await manager.startDaylightSavingTimeVerifier();
			expect(
				saveBusinessHourStub.calledWith({
					timezone: { name: 'timezoneName' },
					timezoneName: 'timezoneName',
					workHours: [{ start: 'startTime', finish: 'finishTime' }],
				}),
			).to.be.true;
			expect(manager.createCronJobsForWorkHours.called).to.be.true;
		});

		it('should log any error on the updating process', async () => {
			sinon.stub(manager, 'getBusinessHourType').returns({ saveBusinessHour: saveBusinessHourStub });
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'hasDaylightSavingTimeChanged').returns(true);
			findActiveBusinessHoursStub.resolves([
				{ timezone: { name: 'timezoneName' }, workHours: [{ start: { time: 'startTime' }, finish: { time: 'finishTime' } }] },
				{ timezone: { name: 'timezoneName2' }, workHours: [{ start: { time: 'startTime' }, finish: { time: 'finishTime' } }] },
			]);
			const error = new Error('update error');
			saveBusinessHourStub.onSecondCall().rejects(error);
			await manager.startDaylightSavingTimeVerifier();
			expect(loggerStub.calledWith(sinon.match({ msg: 'Failed to update business hours with new timezone' }))).to.be.true;
			expect(manager.createCronJobsForWorkHours.called).to.be.true;
		});

		it('should NOT throw any error even if the business hour has an invalid type', async () => {
			sinon.stub(manager, 'getBusinessHourType').returns({ saveBusinessHour: saveBusinessHourStub });
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'hasDaylightSavingTimeChanged').returns(true);
			findActiveBusinessHoursStub.resolves([
				{
					type: 'invalid',
					timezone: { name: 'timezoneName' },
					workHours: [{ start: { time: 'startTime' }, finish: { time: 'finishTime' } }],
				},
			]);
			await expect(manager.startDaylightSavingTimeVerifier()).not.to.be.rejected;
			expect(loggerStub.called).to.be.false;
		});
	});
});
