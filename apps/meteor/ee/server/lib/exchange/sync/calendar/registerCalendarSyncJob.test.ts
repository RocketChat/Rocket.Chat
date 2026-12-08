import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';
import { DEFAULT_INTERVAL_HOURS } from '../../../../../lib/exchange/calendarSyncSchedule';

const mocks = new ModuleMocker(globalThis);
const get = mocks.fn<(key: string) => unknown>();
const has = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const add = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const remove = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const watchMultiple = mocks.fn<(keys: string[], callback: () => Promise<void>) => unknown>();
const stopWatching = mocks.fn();
const discardUpcomingImportedBySource = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const removeAll = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const whenSyncsIdle = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const findAllUserIds = mocks.fn<(...args: unknown[]) => Promise<unknown>>();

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
				logger: { debug: mocks.fn(), info: mocks.fn(), warn: mocks.fn(), error: mocks.fn() },
				runCalendarSync: mocks.fn(),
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
			get.mockImplementation((key: string) => values[key]);
		};

		beforeEach(() => {
			mocks.clearAllMocks();
			has.mockResolvedValue(false);
			add.mockResolvedValue(undefined);
			remove.mockResolvedValue(undefined);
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

				expect(add).toHaveBeenCalledWith(CALENDAR_SYNC_JOB, schedule, expect.any(Function), { renewLock: true });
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

				expect(add).toHaveBeenCalledWith(CALENDAR_SYNC_JOB, schedule, expect.any(Function), { renewLock: true });
			});
		});

		[0, -5, NaN, 0.5].forEach((hours) => {
			it(`falls back to the default interval for ${hours}`, async () => {
				settingsOf({ Exchange_Calendar_Sync_Interval: hours });

				await configureCalendarSyncJob();

				expect(add).toHaveBeenCalledWith(CALENDAR_SYNC_JOB, `0 */${DEFAULT_INTERVAL_HOURS} * * *`, expect.any(Function), {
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

				expect(add).not.toHaveBeenCalled();
			});
		});

		it('removes the existing job before scheduling it again', async () => {
			has.mockResolvedValue(true);

			await configureCalendarSyncJob();

			expect(remove).toHaveBeenCalledWith(CALENDAR_SYNC_JOB);
			expect(add).toHaveBeenCalledWith(CALENDAR_SYNC_JOB, expect.anything(), expect.any(Function), { renewLock: true });
		});
	});

	describe('registerCalendarSyncJob', () => {
		const flush = () => new Promise((resolve) => setImmediate(resolve));

		beforeEach(() => {
			mocks.clearAllMocks();
			has.mockResolvedValue(false);
			add.mockResolvedValue(undefined);
			remove.mockResolvedValue(undefined);
			watchMultiple.mockReturnValue(stopWatching);
			discardUpcomingImportedBySource.mockResolvedValue(0);
			removeAll.mockResolvedValue(undefined);
			whenSyncsIdle.mockResolvedValue(undefined);
			findAllUserIds.mockResolvedValue([]);
			get.mockImplementation((key: string) => ({ Outlook_Calendar_Enabled: true, Exchange_Mode: 'server' })[key]);
		});

		it('watches the settings that decide whether the job exists at all', () => {
			registerCalendarSyncJob();

			expect(watchMultiple).toHaveBeenCalledWith(
				['Outlook_Calendar_Enabled', 'Exchange_Mode', 'Exchange_Calendar_Sync_Interval'],
				expect.any(Function),
			);
		});

		it('reconfigures the job when a watched setting changes', async () => {
			registerCalendarSyncJob();

			await watchMultiple.mock.calls[0][1]();
			await flush();

			expect(add).toHaveBeenCalled();
		});

		it('does not re-add the job when the cleanup lands while a reconfiguration is in flight', async () => {
			let resume: (exists: boolean) => void = () => undefined;
			has.mockImplementationOnce(
				() =>
					new Promise<boolean>((resolve) => {
						resume = resolve;
					}),
			);

			const unregister = registerCalendarSyncJob();
			watchMultiple.mock.calls[0][1]();

			unregister();
			resume(false);
			await flush();

			expect(add).not.toHaveBeenCalled();
		});

		it('discards the upcoming events the sync imported, and the cursors with it, when it is switched off', async () => {
			registerCalendarSyncJob();

			await watchMultiple.mock.calls[0][1]();
			await flush();

			get.mockImplementation((key: string) => ({ Outlook_Calendar_Enabled: true, Exchange_Mode: 'legacy' })[key]);

			await watchMultiple.mock.calls[0][1]();
			await flush();

			expect(discardUpcomingImportedBySource).toHaveBeenCalledWith('outlook', []);
			expect(removeAll).toHaveBeenCalled();
		});

		it('refreshes the presence of every mailbox the sync had touched', async () => {
			findAllUserIds.mockResolvedValue(['u1', 'u2']);
			removeAll.mockImplementation(async () => findAllUserIds.mockResolvedValue([]));

			registerCalendarSyncJob();
			const notify = watchMultiple.mock.calls[0][1];

			await notify();
			await flush();

			get.mockImplementation((key: string) => ({ Outlook_Calendar_Enabled: true, Exchange_Mode: 'legacy' })[key]);

			await notify();
			await flush();

			expect(discardUpcomingImportedBySource).toHaveBeenCalledWith('outlook', ['u1', 'u2']);
		});

		it('leaves the imported events alone when the cursors cannot be cleared', async () => {
			registerCalendarSyncJob();
			const notify = watchMultiple.mock.calls[0][1];

			await notify();
			await flush();

			removeAll.mockRejectedValueOnce(new Error('mongo is down'));

			get.mockImplementation((key: string) => ({ Outlook_Calendar_Enabled: true, Exchange_Mode: 'legacy' })[key]);

			await notify();
			await flush();

			expect(discardUpcomingImportedBySource).not.toHaveBeenCalled();
		});

		it('stops watching and drops the job when the returned cleanup runs', async () => {
			has.mockResolvedValue(true);

			registerCalendarSyncJob()();
			await flush();

			expect(stopWatching).toHaveBeenCalled();
			expect(remove).toHaveBeenCalledWith(CALENDAR_SYNC_JOB);
		});
	});
});
