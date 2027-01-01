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
		let clock: sinon.SinonFakeTimers | undefined;
		// 14 March 2027 is a Sunday. No Z: business hour jobs run in the server's time zone.
		const setTime = (time: string) => {
			clock = sinon.useFakeTimers({ now: new Date(`2027-03-14T${time}`), toFake: ['Date'] });
		};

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
			clock?.restore();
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
			sinon.stub(manager.behavior, 'findHoursToCreateJobs').resolves([]);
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
			setTime('07:00:00');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(true);
			const onStart = sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			sinon.stub(manager.behavior, 'findHoursToCreateJobs').resolves([]);
			await manager.verifyDaylightSavingTimeOnSchedule();
			expect(onStart.called).to.be.true;
		});

		it('should close the business hours whose corrected close falls in the current minute', async () => {
			setTime('07:00:00');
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

		it('should close the business hours whose corrected close falls in a minute that passed during the run', async () => {
			setTime('07:00:59');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(true);
			sinon.stub(manager.behavior, 'onStartBusinessHours').callsFake(async () => {
				clock?.tick(62_000);
			});
			sinon
				.stub(manager.behavior, 'findHoursToCreateJobs')
				.resolves([{ start: [], finish: [{ day: 'Sunday', times: ['06:59', '07:00', '07:02', '07:03'] }] }]);
			const close = sinon.stub(manager.behavior, 'closeBusinessHoursByDayAndHour').resolves();
			await manager.verifyDaylightSavingTimeOnSchedule();
			expect(close.args).to.deep.equal([
				['Sunday', '07:00'],
				['Sunday', '07:02'],
			]);
		});

		it('should run the later closes when one close fails', async () => {
			setTime('07:00:59');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(true);
			sinon.stub(manager.behavior, 'onStartBusinessHours').callsFake(async () => {
				clock?.tick(62_000);
			});
			sinon
				.stub(manager.behavior, 'findHoursToCreateJobs')
				.resolves([{ start: [], finish: [{ day: 'Sunday', times: ['07:00', '07:02'] }] }]);
			const close = sinon.stub(manager.behavior, 'closeBusinessHoursByDayAndHour');
			close.onFirstCall().rejects(new Error('fail'));
			close.onSecondCall().resolves();
			await manager.verifyDaylightSavingTimeOnSchedule();
			expect(close.args).to.deep.equal([
				['Sunday', '07:00'],
				['Sunday', '07:02'],
			]);
			expect(loggerStub.calledOnce).to.be.true;
		});

		it('should close the business hours whose corrected close falls in the current minute when the manager starts', async () => {
			setTime('07:00:00');
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'setupCallbacks');
			sinon.stub(manager, 'cleanupDisabledDepartmentReferences');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(true);
			const onStart = sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			sinon.stub(manager.behavior, 'findHoursToCreateJobs').resolves([{ start: [], finish: [{ day: 'Sunday', times: ['07:00'] }] }]);
			const close = sinon.stub(manager.behavior, 'closeBusinessHoursByDayAndHour').resolves();
			await manager.startManager();
			expect(close.calledOnceWithExactly('Sunday', '07:00')).to.be.true;
			expect(onStart.calledBefore(close)).to.be.true;
		});

		it('should NOT close any business hours when the manager starts without a correction', async () => {
			setTime('07:00:00');
			sinon.stub(manager, 'createCronJobsForWorkHours');
			sinon.stub(manager, 'setupCallbacks');
			sinon.stub(manager, 'cleanupDisabledDepartmentReferences');
			sinon.stub(manager, 'startDaylightSavingTimeVerifier').resolves(false);
			sinon.stub(manager.behavior, 'onStartBusinessHours').resolves();
			sinon.stub(manager.behavior, 'findHoursToCreateJobs').resolves([{ start: [], finish: [{ day: 'Sunday', times: ['07:00'] }] }]);
			const close = sinon.stub(manager.behavior, 'closeBusinessHoursByDayAndHour').resolves();
			await manager.startManager();
			expect(close.called).to.be.false;
		});

		it('should NOT close any business hours when no corrected close falls in the current minute', async () => {
			setTime('07:00:00');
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
