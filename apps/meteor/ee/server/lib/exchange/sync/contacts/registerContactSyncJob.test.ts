import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const sandbox = sinon.createSandbox();
const get = sandbox.stub<[key: string], unknown>();
const has = sandbox.stub<[...args: unknown[]], Promise<unknown>>();
const add = sandbox.stub<[job: string, schedule: string, callback: () => Promise<void>, ...options: unknown[]], Promise<unknown>>();
const remove = sandbox.stub<[...args: unknown[]], Promise<unknown>>();
const watchMultiple = sandbox.stub<[keys: string[], callback: () => Promise<void>], unknown>();
const stopWatching = sandbox.stub();
const runContactSync = sandbox.stub<[...args: unknown[]], Promise<unknown>>();

const settingsOf = (over: Record<string, unknown> = {}) => {
	const values: Record<string, unknown> = {
		Outlook_Calendar_Enabled: true,
		Exchange_Mode: 'server',
		Exchange_Contacts_Sync_Enabled: true,
		...over,
	};
	get.callsFake((key: string) => values[key]);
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
			sandbox.reset();
			has.resolves(false);
			add.resolves(undefined);
			remove.resolves(undefined);
			watchMultiple.returns(stopWatching);
			runContactSync.resolves(undefined);
			settingsOf();
		});

		describe('scheduling', () => {
			it('runs the contact sync when the job fires', async () => {
				await configureContactSyncJob();

				await add.args[0][2]();

				expect(runContactSync.called).to.be.true;
			});

			it('keeps the job locked for as long as a run lasts', async () => {
				await configureContactSyncJob();

				sinon.assert.calledWithExactly(add, CONTACT_SYNC_JOB, sinon.match.string, sinon.match.func, { renewLock: true });
			});

			it('removes the job it already had, so a settings change does not stack two of them', async () => {
				has.resolves(true);

				await configureContactSyncJob();

				sinon.assert.calledWithExactly(remove, CONTACT_SYNC_JOB);
				sinon.assert.callOrder(remove, add);
			});

			it('does not reach for a job that was never scheduled', async () => {
				await configureContactSyncJob();

				expect(remove.called).to.be.false;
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

					expect(add.called).to.be.false;
				});
			});

			it('takes the running job down when the setting that justified it is turned off', async () => {
				settingsOf({ Exchange_Contacts_Sync_Enabled: false });
				has.resolves(true);

				await configureContactSyncJob();

				sinon.assert.calledWithExactly(remove, CONTACT_SYNC_JOB);
				expect(add.called).to.be.false;
			});
		});
	});

	describe('registerContactSyncJob', () => {
		const flush = () => new Promise((resolve) => setImmediate(resolve));

		beforeEach(() => {
			sandbox.reset();
			has.resolves(false);
			add.resolves(undefined);
			remove.resolves(undefined);
			watchMultiple.returns(stopWatching);
			runContactSync.resolves(undefined);
			settingsOf();
		});

		it('watches the settings that decide whether the job exists at all', () => {
			registerContactSyncJob();

			sinon.assert.calledWithExactly(
				watchMultiple,
				['Outlook_Calendar_Enabled', 'Exchange_Mode', 'Exchange_Contacts_Sync_Enabled'],
				sinon.match.func,
			);
		});

		it('does not re-add the job when the cleanup lands while a reconfiguration is in flight', async () => {
			let resume: (exists: boolean) => void = () => undefined;
			has.onFirstCall().callsFake(
				() =>
					new Promise<boolean>((resolve) => {
						resume = resolve;
					}),
			);

			const unregister = registerContactSyncJob();
			watchMultiple.args[0][1]();

			unregister();
			resume(false);
			await flush();

			expect(add.called).to.be.false;
		});

		it('stops watching and drops the job when the returned cleanup runs', async () => {
			has.resolves(true);

			registerContactSyncJob()();
			await flush();

			expect(stopWatching.called).to.be.true;
			sinon.assert.calledWithExactly(remove, CONTACT_SYNC_JOB);
		});
	});
});
