import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';
import { DEFAULT_INTERVAL_HOURS } from '../../../../../lib/exchange/calendarSyncSchedule';

const get = sinon.stub<[key: string], unknown>();
const has = sinon.stub();
const add = sinon.stub();
const remove = sinon.stub();
const watchMultiple = sinon.stub<[keys: string[], callback: () => Promise<void>], unknown>();
const stopWatching = sinon.stub();
const discardUpcomingImportedBySource = sinon.stub();
const removeAll = sinon.stub();
const whenSyncsIdle = sinon.stub();
const findAllUserIds = sinon.stub();

describe('Calendar sync job', () => {
	let configureCalendarSyncJob: (typeof import('./registerCalendarSyncJob'))['configureCalendarSyncJob'];
	let CALENDAR_SYNC_JOB: (typeof import('./registerCalendarSyncJob'))['CALENDAR_SYNC_JOB'];
	let registerCalendarSyncJob: (typeof import('./registerCalendarSyncJob'))['registerCalendarSyncJob'];

	before(() => {
		mock.module('../../../../../../server/settings', {
			exports: {
				settings: { get, watchMultiple },
			},
		});
		mock.module('@rocket.chat/cron', {
			exports: {
				cronJobs: {
					has,
					add,
					remove,
				},
			},
		});
		mock.module('@rocket.chat/exchange', {
			exports: {
				logger: { debug: sinon.stub(), info: sinon.stub(), warn: sinon.stub(), error: sinon.stub() },
				runCalendarSync: sinon.stub(),
				whenSyncsIdle,
			},
		});
		mock.module('@rocket.chat/core-services', {
			exports: {
				Calendar: { discardUpcomingImportedBySource },
			},
		});
		mockModel('ExchangeCalendarSyncState', { findAllUserIds, removeAll });
		({ configureCalendarSyncJob, CALENDAR_SYNC_JOB, registerCalendarSyncJob } = requireFresh<typeof import('./registerCalendarSyncJob')>(
			require,
			'./registerCalendarSyncJob',
		));
	});

	after(() => {
		mock.restoreAll();
	});

	describe('configureCalendarSyncJob', () => {
		const settingsOf = (over: Record<string, unknown> = {}) => {
			const values: Record<string, unknown> = {
				Outlook_Calendar_Enabled: true,
				Exchange_Mode: 'server',
				Exchange_Calendar_Sync_Interval: 1,
				...over,
			};
			get.callsFake((key: string) => values[key]);
		};

		beforeEach(() => {
			get.reset();
			has.reset();
			add.reset();
			remove.reset();
			watchMultiple.reset();
			stopWatching.reset();
			discardUpcomingImportedBySource.reset();
			removeAll.reset();
			whenSyncsIdle.reset();
			findAllUserIds.reset();
			has.resolves(false);
			add.resolves(undefined);
			remove.resolves(undefined);
			settingsOf();
		});

		(
			[
				[1, '0 */1 * * *'],
				[3, '0 */3 * * *'],
				[12, '0 */12 * * *'],
				[24, '0 0 * * *'],
			] as const
		).forEach(([hours, schedule]) => {
			it(`schedules every ${hours} hours as ${schedule}`, async () => {
				settingsOf({ Exchange_Calendar_Sync_Interval: hours });

				await configureCalendarSyncJob();

				sinon.assert.calledWithExactly(add, CALENDAR_SYNC_JOB, schedule, sinon.match.func, { renewLock: true });
			});
		});

		(
			[
				[5, '0 */4 * * *'],
				[7, '0 */6 * * *'],
				[23, '0 */12 * * *'],
				[48, '0 0 * * *'],
			] as const
		).forEach(([hours, schedule]) => {
			it(`rounds ${hours} hours down to ${schedule} rather than scheduling an uneven cadence`, async () => {
				settingsOf({ Exchange_Calendar_Sync_Interval: hours });

				await configureCalendarSyncJob();

				sinon.assert.calledWithExactly(add, CALENDAR_SYNC_JOB, schedule, sinon.match.func, { renewLock: true });
			});
		});

		[0, -5, NaN, 0.5].forEach((hours) => {
			it(`falls back to the default interval for ${hours}`, async () => {
				settingsOf({ Exchange_Calendar_Sync_Interval: hours });

				await configureCalendarSyncJob();

				sinon.assert.calledWithExactly(add, CALENDAR_SYNC_JOB, `0 */${DEFAULT_INTERVAL_HOURS} * * *`, sinon.match.func, {
					renewLock: true,
				});
			});
		});

		(
			[
				['the integration is off', { Outlook_Calendar_Enabled: false }],
				['the mode is legacy', { Exchange_Mode: 'legacy' }],
			] as const
		).forEach(([scenario, over]) => {
			it(`does not schedule when ${scenario}`, async () => {
				settingsOf(over);

				await configureCalendarSyncJob();

				expect(add.called).to.be.false;
			});
		});

		it('removes the existing job before scheduling it again', async () => {
			has.resolves(true);

			await configureCalendarSyncJob();

			sinon.assert.calledWithExactly(remove, CALENDAR_SYNC_JOB);
			sinon.assert.calledWithExactly(add, CALENDAR_SYNC_JOB, sinon.match.defined, sinon.match.func, { renewLock: true });
		});
	});

	describe('registerCalendarSyncJob', () => {
		const flush = () => new Promise((resolve) => setImmediate(resolve));

		beforeEach(() => {
			get.reset();
			has.reset();
			add.reset();
			remove.reset();
			watchMultiple.reset();
			stopWatching.reset();
			discardUpcomingImportedBySource.reset();
			removeAll.reset();
			whenSyncsIdle.reset();
			findAllUserIds.reset();
			has.resolves(false);
			add.resolves(undefined);
			remove.resolves(undefined);
			watchMultiple.returns(stopWatching);
			discardUpcomingImportedBySource.resolves(0);
			removeAll.resolves(undefined);
			whenSyncsIdle.resolves(undefined);
			findAllUserIds.resolves([]);
			get.callsFake((key: string) => ({ Outlook_Calendar_Enabled: true, Exchange_Mode: 'server' })[key]);
		});

		it('watches the settings that decide whether the job exists at all', () => {
			registerCalendarSyncJob();

			sinon.assert.calledWithExactly(
				watchMultiple,
				['Outlook_Calendar_Enabled', 'Exchange_Mode', 'Exchange_Calendar_Sync_Interval'],
				sinon.match.func,
			);
		});

		it('reconfigures the job when a watched setting changes', async () => {
			registerCalendarSyncJob();

			await watchMultiple.getCall(0).args[1]();
			await flush();

			expect(add.called).to.be.true;
		});

		it('does not re-add the job when the cleanup lands while a reconfiguration is in flight', async () => {
			let resume: (exists: boolean) => void = () => undefined;
			has.onFirstCall().callsFake(
				() =>
					new Promise<boolean>((resolve) => {
						resume = resolve;
					}),
			);

			const unregister = registerCalendarSyncJob();
			watchMultiple.getCall(0).args[1]();

			unregister();
			resume(false);
			await flush();

			expect(add.called).to.be.false;
		});

		it('discards the upcoming events the sync imported, and the cursors with it, when it is switched off', async () => {
			registerCalendarSyncJob();

			await watchMultiple.getCall(0).args[1]();
			await flush();

			get.callsFake((key: string) => ({ Outlook_Calendar_Enabled: true, Exchange_Mode: 'legacy' })[key]);

			await watchMultiple.getCall(0).args[1]();
			await flush();

			sinon.assert.calledWithExactly(discardUpcomingImportedBySource, 'outlook', []);
			expect(removeAll.called).to.be.true;
		});

		it('refreshes the presence of every mailbox the sync had touched', async () => {
			findAllUserIds.resolves(['u1', 'u2']);
			removeAll.callsFake(async () => findAllUserIds.resolves([]));

			registerCalendarSyncJob();
			const notify = watchMultiple.getCall(0).args[1];

			await notify();
			await flush();

			get.callsFake((key: string) => ({ Outlook_Calendar_Enabled: true, Exchange_Mode: 'legacy' })[key]);

			await notify();
			await flush();

			sinon.assert.calledWithExactly(discardUpcomingImportedBySource, 'outlook', ['u1', 'u2']);
		});

		it('leaves the imported events alone when the cursors cannot be cleared', async () => {
			registerCalendarSyncJob();
			const notify = watchMultiple.getCall(0).args[1];

			await notify();
			await flush();

			removeAll.onFirstCall().rejects(new Error('mongo is down'));

			get.callsFake((key: string) => ({ Outlook_Calendar_Enabled: true, Exchange_Mode: 'legacy' })[key]);

			await notify();
			await flush();

			expect(discardUpcomingImportedBySource.called).to.be.false;
		});

		it('stops watching and drops the job when the returned cleanup runs', async () => {
			has.resolves(true);

			registerCalendarSyncJob()();
			await flush();

			expect(stopWatching.called).to.be.true;
			sinon.assert.calledWithExactly(remove, CALENDAR_SYNC_JOB);
		});
	});
});
