import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const get = mocks.fn<(key: string) => unknown>();
const has = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const add = mocks.fn<(job: string, schedule: string, callback: () => Promise<void>, ...options: unknown[]) => Promise<unknown>>();
const remove = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const watchMultiple = mocks.fn<(keys: string[], callback: () => Promise<void>) => unknown>();
const stopWatching = mocks.fn();
const runContactSync = mocks.fn<(...args: unknown[]) => Promise<unknown>>();

const settingsOf = (over: Record<string, unknown> = {}) => {
	const values: Record<string, unknown> = {
		Outlook_Calendar_Enabled: true,
		Exchange_Mode: 'server',
		Exchange_Contacts_Sync_Enabled: true,
		...over,
	};
	get.mockImplementation((key: string) => values[key]);
};

describe('Contact sync job', () => {
	let configureContactSyncJob: (typeof import('./registerContactSyncJob'))['configureContactSyncJob'];
	let registerContactSyncJob: (typeof import('./registerContactSyncJob'))['registerContactSyncJob'];
	let CONTACT_SYNC_JOB: (typeof import('./registerContactSyncJob'))['CONTACT_SYNC_JOB'];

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
		mock.module('./runContactSync', { exports: { runContactSync } });
		({ configureContactSyncJob, registerContactSyncJob, CONTACT_SYNC_JOB } = requireFresh<typeof import('./registerContactSyncJob')>(
			require,
			'./registerContactSyncJob',
		));
	});

	after(() => {
		mock.restoreAll();
	});

	describe('configureContactSyncJob', () => {
		beforeEach(() => {
			mocks.clearAllMocks();
			has.mockResolvedValue(false);
			add.mockResolvedValue(undefined);
			remove.mockResolvedValue(undefined);
			watchMultiple.mockReturnValue(stopWatching);
			runContactSync.mockResolvedValue(undefined);
			settingsOf();
		});

		describe('scheduling', () => {
			it('runs the contact sync when the job fires', async () => {
				await configureContactSyncJob();

				await add.mock.calls[0][2]();

				expect(runContactSync).toHaveBeenCalled();
			});

			it('keeps the job locked for as long as a run lasts', async () => {
				await configureContactSyncJob();

				expect(add).toHaveBeenCalledWith(CONTACT_SYNC_JOB, expect.any(String), expect.any(Function), { renewLock: true });
			});

			it('removes the job it already had, so a settings change does not stack two of them', async () => {
				has.mockResolvedValue(true);

				await configureContactSyncJob();

				expect(remove).toHaveBeenCalledWith(CONTACT_SYNC_JOB);
				expect(remove.mock.invocationCallOrder[0]).toBeLessThan(add.mock.invocationCallOrder[0]);
			});

			it('does not reach for a job that was never scheduled', async () => {
				await configureContactSyncJob();

				expect(remove).not.toHaveBeenCalled();
			});
		});

		describe('what has to be on for it to be scheduled', () => {
			(
				[
					['the feature is off', { Outlook_Calendar_Enabled: false }],
					['the server does not own the sync', { Exchange_Mode: 'legacy' }],
					['contact sync is off on its own', { Exchange_Contacts_Sync_Enabled: false }],
				] as const
			).forEach(([scenario, over]) => {
				it(`schedules nothing while ${scenario}`, async () => {
					settingsOf(over);

					await configureContactSyncJob();

					expect(add).not.toHaveBeenCalled();
				});
			});

			it('takes the running job down when the setting that justified it is turned off', async () => {
				settingsOf({ Exchange_Contacts_Sync_Enabled: false });
				has.mockResolvedValue(true);

				await configureContactSyncJob();

				expect(remove).toHaveBeenCalledWith(CONTACT_SYNC_JOB);
				expect(add).not.toHaveBeenCalled();
			});
		});
	});

	describe('registerContactSyncJob', () => {
		const flush = () => new Promise((resolve) => setImmediate(resolve));

		beforeEach(() => {
			mocks.clearAllMocks();
			has.mockResolvedValue(false);
			add.mockResolvedValue(undefined);
			remove.mockResolvedValue(undefined);
			watchMultiple.mockReturnValue(stopWatching);
			runContactSync.mockResolvedValue(undefined);
			settingsOf();
		});

		it('watches the settings that decide whether the job exists at all', () => {
			registerContactSyncJob();

			expect(watchMultiple).toHaveBeenCalledWith(
				['Outlook_Calendar_Enabled', 'Exchange_Mode', 'Exchange_Contacts_Sync_Enabled'],
				expect.any(Function),
			);
		});

		it('does not re-add the job when the cleanup lands while a reconfiguration is in flight', async () => {
			let resume: (exists: boolean) => void = () => undefined;
			has.mockImplementationOnce(
				() =>
					new Promise<boolean>((resolve) => {
						resume = resolve;
					}),
			);

			const unregister = registerContactSyncJob();
			watchMultiple.mock.calls[0][1]();

			unregister();
			resume(false);
			await flush();

			expect(add).not.toHaveBeenCalled();
		});

		it('stops watching and drops the job when the returned cleanup runs', async () => {
			has.mockResolvedValue(true);

			registerContactSyncJob()();
			await flush();

			expect(stopWatching).toHaveBeenCalled();
			expect(remove).toHaveBeenCalledWith(CONTACT_SYNC_JOB);
		});
	});
});
