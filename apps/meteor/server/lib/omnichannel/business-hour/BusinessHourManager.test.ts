/* oxlint-disable @typescript-eslint/no-empty-function */
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { AgendaCronJobs } from '@rocket.chat/cron';
import type { IWorkHoursCronJobsWrapper } from '@rocket.chat/models';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import type { Db } from 'mongodb';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import sinon from 'sinon';

const formatStub = sinon.stub().returns('00:00');
const isSameStub = sinon.stub().returns(true);
const isDSTStub = sinon.stub().returns(true);

const momentStub = sinon.stub().returns({
	utc: () => ({
		tz: () => ({
			format: formatStub,
			isSame: isSameStub,
			isDST: isDSTStub,
		}),
	}),
});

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

	describe('removeCronJobs()', () => {
		let removeByNamePatternStub: sinon.SinonStub;
		let manager: any;

		beforeEach(() => {
			removeByNamePatternStub = sinon.stub().resolves();
			manager = new BusinessHourManager({ removeByNamePattern: removeByNamePatternStub });
		});

		it('should remove the business hour jobs even when this instance has not scheduled any', async () => {
			await manager.removeCronJobs();
			expect(removeByNamePatternStub.calledOnce).to.be.true;
		});

		it('should remove only business hour jobs', async () => {
			await manager.removeCronJobs();
			const [pattern] = removeByNamePatternStub.firstCall.args;

			for (const name of ['Sunday/00:00/open', 'Tuesday/12:00/open', 'Saturday/23:59/close']) {
				expect(pattern.test(name), name).to.be.true;
			}
			for (const name of ['livechat-business-hour-daylight-saving-time-verifier', 'Cleanup OEmbed cache', 'NPS']) {
				expect(pattern.test(name), name).to.be.false;
			}
		});
	});
});

describe('[OC] BusinessHourManager on a multi-instance workspace', () => {
	let replSet: MongoMemoryReplSet;
	let client: MongoClient;
	let db: Db;
	let workHours: IWorkHoursCronJobsWrapper;
	const schedulers: AgendaCronJobs[] = [];

	const tuesday = (open: string, close: string): IWorkHoursCronJobsWrapper => ({
		start: [{ day: 'Tuesday', times: [open] }],
		finish: [{ day: 'Tuesday', times: [close] }],
	});

	const startInstance = async (findHoursToCreateJobs = async () => [workHours]) => {
		const cronJobs = new AgendaCronJobs();
		await cronJobs.start(db);
		schedulers.push(cronJobs);

		const manager = new BusinessHourManager(cronJobs);
		manager.registerBusinessHourBehavior({ findHoursToCreateJobs });
		return manager;
	};

	before(async () => {
		replSet = await MongoMemoryReplSet.create({ replSet: { storageEngine: 'wiredTiger' } });
		client = await MongoClient.connect(replSet.getUri());
		db = client.db('business_hour_manager_test');

		mock.module('../../../settings', { exports: { settings: { get: () => true } } });
		({ BusinessHourManager } = await import('./BusinessHourManager'));
	});

	after(async () => {
		await Promise.all(schedulers.map((cronJobs) => (cronJobs as any).scheduler.stop()));
		mock.restoreAll();
		await client.close();
		await replSet.stop();
	});

	it('should keep only the jobs of the last work hours saved, whichever instance saved the earlier ones', async () => {
		workHours = tuesday('09:00', '14:00');
		const a = await startInstance();
		const b = await startInstance();
		await a.createCronJobsForWorkHours();
		await b.createCronJobsForWorkHours();

		workHours = tuesday('10:00', '15:00');
		await a.createCronJobsForWorkHours();
		workHours = tuesday('12:00', '17:00');
		await b.createCronJobsForWorkHours();

		const jobNames = (await db.collection('rocketchat_cron').find().toArray()).map(({ name }) => name).sort();
		expect(jobNames).to.deep.equal(['Tuesday/12:00/open', 'Tuesday/17:00/close']);
	});

	it('should keep only the jobs of the last work hours saved when another instance saves while this one rebuilds', async () => {
		const readOnA = Promise.withResolvers<void>();
		const savedOnB = Promise.withResolvers<void>();
		let firstRead = true;
		const a = await startInstance(async () => {
			const hours = workHours;
			if (firstRead) {
				firstRead = false;
				readOnA.resolve();
				await savedOnB.promise;
			}
			return [hours];
		});
		const b = await startInstance();

		workHours = tuesday('09:00', '16:00');
		const savingOnA = a.createCronJobsForWorkHours();
		await readOnA.promise;

		workHours = tuesday('09:00', '18:00');
		await b.createCronJobsForWorkHours();
		savedOnB.resolve();
		await savingOnA;

		const jobNames = (await db.collection('rocketchat_cron').find().toArray()).map(({ name }) => name).sort();
		expect(jobNames).to.deep.equal(['Tuesday/09:00/open', 'Tuesday/18:00/close']);
	});
});
