/* oxlint-disable @typescript-eslint/no-empty-function */
import { after, afterEach, before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const formatStub = sinon.stub().returns('00:00');
const isSameStub = sinon.stub().returns(true);
const isDSTStub = sinon.stub().returns(true);

const defaultMoment = {
	utc: () => ({
		tz: () => ({
			format: formatStub,
			isSame: isSameStub,
			isDST: isDSTStub,
		}),
	}),
};
const momentStub = sinon.stub().returns(defaultMoment);
// Makes moment() report the given server-local day and time.
const atLocalTime = (day: string, hour: string) => momentStub.returns({ format: (pattern: string) => (pattern === 'dddd' ? day : hour) });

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
		mock.module('moment-timezone', { exports: { default: momentStub } });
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

		it('should return false if the provided timezone is equal to the current one (No changes in the timezone)', () => {
			formatStub.returns('00:00');
			expect(manager.hasDaylightSavingTimeChanged({ name: 'test', utc: '00:00' })).to.be.false;
		});

		it('should return false if the provided timezone is different to the current one, the current time is in DST but there is no difference between times (current, stored)', () => {
			isDSTStub.returns(true);
			formatStub.returns('01:00');
			isSameStub.returns(true);
			expect(manager.hasDaylightSavingTimeChanged({ name: 'test', utc: '00:00' })).to.be.false;
		});

		it('should return false if the provided timezone is different to the current one, the current time is NOT in DST but there is no difference between times (current, stored)', () => {
			isDSTStub.returns(false);
			formatStub.returns('01:00');
			isSameStub.returns(true);
			expect(manager.hasDaylightSavingTimeChanged({ name: 'test', utc: '00:00' })).to.be.false;
		});

		it('should return true if the provided timezone is different to the current one, the current time is in DST and the current time is different than the stored one', () => {
			isDSTStub.returns(true);
			formatStub.returns('01:00');
			isSameStub.returns(false);
			expect(manager.hasDaylightSavingTimeChanged({ name: 'test', utc: '00:00' })).to.be.true;
		});

		it('should return true if the provided timezone is different to the current one, the current time is NOT in DST and the current time is different than the stored one', () => {
			isDSTStub.returns(false);
			formatStub.returns('01:00');
			isSameStub.returns(false);
			expect(manager.hasDaylightSavingTimeChanged({ name: 'test', utc: '00:00' })).to.be.true;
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
				findHoursToCreateJobs: () => {},
				closeBusinessHoursByDayAndHour: () => {},
			});
		});

		afterEach(() => {
			sinon.restore();
			loggerStub.resetHistory();
			saveBusinessHourStub.reset();
			momentStub.returns(defaultMoment);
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

		it('should run the DST verifier every hour', async () => {
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'setupCallbacks');
			sinon.stub(manager, 'cleanupDisabledDepartmentReferences');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier');
			cronAddStub.resetHistory();
			await manager.startManager();
			expect(cronAddStub.calledWith('livechat-business-hour-daylight-saving-time-verifier', '0 * * * *')).to.be.true;
		});

		it('should verify DST before opening the business hours when the manager starts', async () => {
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'setupCallbacks');
			sinon.stub(manager, 'cleanupDisabledDepartmentReferences');
			let finishVerifier!: (changed: boolean) => void;
			const verifier = sinon.stub(manager, 'startDaylightSavingTimeVerifier').returns(
				new Promise<boolean>((resolve) => {
					finishVerifier = resolve;
				}),
			);
			const onStart = sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			const started = manager.startManager();
			await new Promise((resolve) => setImmediate(resolve));
			expect(verifier.called).to.be.true;
			expect(onStart.called).to.be.false;
			finishVerifier(true);
			await started;
			expect(onStart.calledOnce).to.be.true;
		});

		it('should still open the business hours when the DST verifier fails on start', async () => {
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'setupCallbacks');
			sinon.stub(manager, 'cleanupDisabledDepartmentReferences');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').rejects(new Error('fail'));
			const onStart = sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			await manager.startManager();
			expect(onStart.called).to.be.true;
			expect(loggerStub.called).to.be.true;
		});

		it('should re-evaluate the open business hours when a scheduled run corrects the hours', async () => {
			atLocalTime('Sunday', '07:00');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(true);
			const onStart = sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			sinon.stub(manager.behavior, 'findHoursToCreateJobs').resolves([]);
			await manager.verifyDaylightSavingTimeOnSchedule();
			expect(onStart.called).to.be.true;
		});

		it('should close the business hours whose corrected close falls in the current minute', async () => {
			atLocalTime('Sunday', '07:00');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(true);
			const onStart = sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			sinon
				.stub(manager.behavior, 'findHoursToCreateJobs')
				.resolves([{ start: [], finish: [{ day: 'Sunday', times: ['03:00', '07:00'] }] }]);
			const close = sinon.stub(manager.behavior, 'closeBusinessHoursByDayAndHour').resolves();
			await manager.verifyDaylightSavingTimeOnSchedule();
			expect(close.calledOnceWithExactly('Sunday', '07:00')).to.be.true;
			expect(onStart.calledBefore(close)).to.be.true;
		});

		it('should NOT close any business hours when no corrected close falls in the current minute', async () => {
			atLocalTime('Sunday', '07:00');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(true);
			sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			sinon.stub(manager.behavior, 'findHoursToCreateJobs').resolves([
				{
					start: [],
					finish: [
						{ day: 'Sunday', times: ['08:00'] },
						{ day: 'Monday', times: ['07:00'] },
					],
				},
			]);
			const close = sinon.stub(manager.behavior, 'closeBusinessHoursByDayAndHour').resolves();
			await manager.verifyDaylightSavingTimeOnSchedule();
			expect(close.called).to.be.false;
		});

		it('should NOT re-evaluate the open business hours when a scheduled run changes nothing', async () => {
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(false);
			const onStart = sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			await manager.verifyDaylightSavingTimeOnSchedule();
			expect(onStart.called).to.be.false;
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
			expect(await manager.startDaylightSavingTimeVerifier()).to.be.false;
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
			expect(await manager.startDaylightSavingTimeVerifier()).to.be.true;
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
			expect(await manager.startDaylightSavingTimeVerifier()).to.be.true;
			expect(loggerStub.calledWith(sinon.match({ msg: 'Failed to update business hours with new timezone' }))).to.be.true;
			expect(manager.createCronJobsForWorkHours.called).to.be.true;
		});

		it('should return false and keep the cron jobs when every update fails', async () => {
			sinon.stub(manager, 'getBusinessHourType').returns({ saveBusinessHour: saveBusinessHourStub });
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'hasDaylightSavingTimeChanged').returns(true);
			findActiveBusinessHoursStub.resolves([
				{ timezone: { name: 'timezoneName' }, workHours: [{ start: { time: 'startTime' }, finish: { time: 'finishTime' } }] },
			]);
			saveBusinessHourStub.rejects(new Error('update error'));
			expect(await manager.startDaylightSavingTimeVerifier()).to.be.false;
			expect(loggerStub.calledWith(sinon.match({ msg: 'Failed to update business hours with new timezone' }))).to.be.true;
			expect(manager.createCronJobsForWorkHours.called).to.be.false;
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
