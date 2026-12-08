import { after, before, beforeEach, describe, it, mock } from 'node:test';

import * as exchange from '@rocket.chat/exchange';
import * as syncLimits from '@rocket.chat/exchange/dist/sync/limits';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { MongoServerError } from 'mongodb';
import sinon from 'sinon';

import type { UserContactSyncOutcome } from './syncUserContacts';
import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const { ExchangeError, MAILBOX_CONCURRENCY } = exchange;

const syncUserContacts = sinon.stub<[provider: unknown, uid: string, ...rest: unknown[]], Promise<UserContactSyncOutcome>>();
const getExchangeProvider = sinon.stub();
const isServerSyncEnabled = sinon.stub();
const iterateMailboxCandidates = sinon.stub();
const hasSyncedSince = sinon.stub();
const findOneUserById = sinon.stub<[uid: string], Promise<{ _id: string } | null>>();
const settingsGet = sinon.stub<[key: string], unknown>();
const acquireLease = sinon.stub<[scope: string, uid: string, token: string, ...rest: unknown[]], Promise<unknown>>();
const releaseLease = sinon.stub<[scope: string, uid: string, token: string, ...rest: unknown[]], Promise<unknown>>();

const leases = new Map<string, string>();

const outcome = (over: Partial<UserContactSyncOutcome> = {}): UserContactSyncOutcome => ({
	folders: 0,
	upserted: 0,
	modified: 0,
	deleted: 0,
	pruned: 0,
	failed: 0,
	fatal: false,
	...over,
});

const from = (items: { uid: string; mailbox?: string }[]) =>
	async function* () {
		yield* items;
	};

const settingsOf = (over: Record<string, unknown> = {}) => {
	const values: Record<string, unknown> = {
		Exchange_Contacts_Sync_Enabled: true,
		Exchange_Contacts_Default_Region: 'AR',
		Exchange_Contacts_Sync_Interval_Days: 1,
		...over,
	};
	settingsGet.callsFake((key: string) => values[key]);
};

const deferred = () => {
	let resolve: (value: UserContactSyncOutcome) => void = () => undefined;
	const promise = new Promise<UserContactSyncOutcome>((r) => {
		resolve = r;
	});

	return { promise, resolve };
};

describe('runContactSync', () => {
	let runContactSync: (typeof import('./runContactSync'))['runContactSync'];

	before(() => {
		mock.module('./syncUserContacts', { exports: { syncUserContacts } });
		mockModel('ExchangeContactSyncState', { hasSyncedSince });
		mockModel('Users', { findOneById: findOneUserById });
		mockModel('ExchangeSyncLease', {
			acquireLease,
			releaseLease,
		});
		mock.module('../../../../../../server/settings', { exports: { settings: { get: settingsGet } } });
		mock.module('@rocket.chat/exchange/dist/sync/limits', {
			exports: {
				...syncLimits,
				MAX_THROTTLED_MAILBOXES_IN_A_ROW: 3,
			},
		});
		mock.module('@rocket.chat/exchange', {
			exports: {
				...exchange,
				...requireFresh<typeof import('@rocket.chat/exchange/dist/sync/throttledStreak')>(
					require,
					'@rocket.chat/exchange/dist/sync/throttledStreak',
				),
				iterateMailboxCandidates,
				getExchangeProvider,
				isServerSyncEnabled,
			},
		});
		({ runContactSync } = requireFresh<typeof import('./runContactSync')>(require, './runContactSync'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		syncUserContacts.reset();
		getExchangeProvider.reset();
		isServerSyncEnabled.reset();
		iterateMailboxCandidates.reset();
		hasSyncedSince.reset();
		findOneUserById.reset();
		settingsGet.reset();
		acquireLease.reset();
		releaseLease.reset();
		isServerSyncEnabled.returns(true);
		getExchangeProvider.returns({ id: 'ews' });
		syncUserContacts.resolves(outcome());
		hasSyncedSince.resolves(false);
		findOneUserById.callsFake(async (uid: string) => ({ _id: uid }));
		iterateMailboxCandidates.callsFake(from([{ uid: 'a', mailbox: 'a@corp.example' }]));
		settingsOf();
		leases.clear();
		acquireLease.callsFake(async (scope: string, uid: string, token: string) => {
			if (leases.has(`${scope}:${uid}`)) {
				throw new MongoServerError({ code: 11000, message: 'E11000 duplicate key error' });
			}
			leases.set(`${scope}:${uid}`, token);
			return { upsertedCount: 1, modifiedCount: 0 };
		});
		releaseLease.callsFake(async (scope: string, uid: string, token: string) => {
			if (leases.get(`${scope}:${uid}`) !== token) {
				return { deletedCount: 0 };
			}
			leases.delete(`${scope}:${uid}`);
			return { deletedCount: 1 };
		});
	});

	describe('whether the run happens at all', () => {
		it('does nothing while the server does not own the sync', async () => {
			isServerSyncEnabled.returns(false);

			await expect(runContactSync()).to.eventually.deep.include({ mailboxes: 0 });
			expect(iterateMailboxCandidates.called).to.be.false;
		});

		it('does nothing while contact sync is off, even with the server sync on', async () => {
			settingsOf({ Exchange_Contacts_Sync_Enabled: false });

			await expect(runContactSync()).to.eventually.deep.include({ mailboxes: 0 });
			expect(iterateMailboxCandidates.called).to.be.false;
		});

		it('stays quiet when the connection is not configured yet', async () => {
			getExchangeProvider.callsFake(() => {
				throw new ExchangeError('not-configured', 'no credentials');
			});

			await expect(runContactSync()).to.eventually.deep.include({ mailboxes: 0 });
		});

		it('lets any other failure out, so a broken run is not read as an empty one', async () => {
			getExchangeProvider.callsFake(() => {
				throw new ExchangeError('host-not-allowed', 'blocked');
			});

			await expect(runContactSync()).to.be.rejected.and.eventually.deep.include({ code: 'host-not-allowed' });
		});

		it('skips a second run while the first is still going', async () => {
			const first = deferred();
			syncUserContacts.onFirstCall().returns(first.promise);

			const running = runContactSync();

			await expect(runContactSync()).to.eventually.deep.include({ mailboxes: 0 });

			first.resolve(outcome());
			await running;
			expect(syncUserContacts.callCount).to.equal(1);
		});
	});

	describe('choosing the mailboxes', () => {
		it('counts a user with no resolvable mailbox as skipped and syncs the rest', async () => {
			iterateMailboxCandidates.callsFake(from([{ uid: 'a' }, { uid: 'b', mailbox: 'b@corp.example' }]));

			const summary = await runContactSync();

			expect(summary).to.deep.include({ skipped: 1, mailboxes: 1 });
			expect(syncUserContacts.callCount).to.equal(1);
		});

		it('skips a user deleted after the run listed them', async () => {
			iterateMailboxCandidates.callsFake(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			findOneUserById.callsFake(async (uid: string) => (uid === 'a' ? null : { _id: uid }));

			const summary = await runContactSync();

			expect(summary).to.deep.include({ skipped: 1, mailboxes: 1 });
			expect(syncUserContacts.callCount).to.equal(1);
			sinon.assert.calledWithExactly(syncUserContacts, sinon.match.defined, 'b', 'b@corp.example', 'AR');
		});

		it('leaves a mailbox alone until its interval has gone by', async () => {
			iterateMailboxCandidates.callsFake(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			hasSyncedSince.onFirstCall().resolves(true);

			const summary = await runContactSync();

			expect(summary).to.deep.include({ notDue: 1, mailboxes: 1 });
		});

		it('leaves a mailbox alone while another sync holds its lease', async () => {
			iterateMailboxCandidates.callsFake(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			leases.set('contacts:a', 'held-elsewhere');

			const summary = await runContactSync();

			expect(syncUserContacts.callCount).to.equal(1);
			expect(syncUserContacts.getCall(0).args[2]).to.equal('b@corp.example');
			expect(summary).to.deep.include({ mailboxes: 1, skipped: 1 });
			expect(leases.get('contacts:a')).to.equal('held-elsewhere');
		});

		it('takes a lease of its own, so a calendar sync of the same user does not hold it back', async () => {
			leases.set('calendar:a', 'held-by-calendar');

			const summary = await runContactSync();

			expect(summary).to.deep.include({ mailboxes: 1, skipped: 0 });
		});

		it('releases the lease once the run is over, so the next one is not locked out', async () => {
			await runContactSync();

			sinon.assert.calledWithExactly(releaseLease, 'contacts', 'a', acquireLease.getCall(0).args[2]);
			expect(leases.has('contacts:a')).to.equal(false);
		});

		it('passes the configured region down to every mailbox', async () => {
			await runContactSync();

			sinon.assert.calledWithExactly(syncUserContacts, { id: 'ews' }, 'a', 'a@corp.example', 'AR');
		});

		it('falls back to no region rather than passing undefined down', async () => {
			settingsOf({ Exchange_Contacts_Default_Region: undefined });

			await runContactSync();

			sinon.assert.calledWithExactly(syncUserContacts, { id: 'ews' }, 'a', 'a@corp.example', '');
		});

		it('never has more mailboxes open than the concurrency allows', async () => {
			const mailboxes = Array.from({ length: MAILBOX_CONCURRENCY + 3 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@corp.example` }));
			iterateMailboxCandidates.callsFake(from(mailboxes));

			let open = 0;
			let peak = 0;
			syncUserContacts.callsFake(async () => {
				open++;
				peak = Math.max(peak, open);
				await Promise.resolve();
				open--;

				return outcome();
			});

			await runContactSync();

			expect(peak).to.be.at.most(MAILBOX_CONCURRENCY);
			expect(syncUserContacts.callCount).to.equal(mailboxes.length);
		});
	});

	describe('adding up the run', () => {
		it('adds up the counters of every mailbox', async () => {
			iterateMailboxCandidates.callsFake(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			syncUserContacts
				.onFirstCall()
				.resolves(outcome({ folders: 2, upserted: 3, pruned: 1 }))
				.onSecondCall()
				.resolves(outcome({ folders: 1, modified: 4, deleted: 2, failed: 1 }));

			const summary = await runContactSync();

			expect(summary).to.deep.include({
				mailboxes: 2,
				folders: 3,
				upserted: 3,
				modified: 4,
				deleted: 2,
				pruned: 1,
				failed: 1,
				aborted: false,
			});
		});

		it('stops opening mailboxes once one failed in a way the next would fail too', async () => {
			iterateMailboxCandidates.callsFake(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			syncUserContacts.onFirstCall().resolves(outcome({ fatal: true, failed: 1 }));

			const summary = await runContactSync();

			expect(summary.aborted).to.equal(true);
			expect(syncUserContacts.callCount).to.equal(1);
		});

		it('stops opening mailboxes at the third in a row that comes back throttled', async () => {
			iterateMailboxCandidates.callsFake(from(Array.from({ length: 20 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@corp.example` }))));
			syncUserContacts.callsFake(async (_provider: unknown, uid: string) =>
				['u0', 'u1', 'u2'].includes(uid)
					? outcome({ failed: 1, error: new ExchangeError('mailbox-rate-limited', 'throttled') })
					: outcome(),
			);

			const summary = await runContactSync();

			expect(summary.aborted).to.equal(true);
			expect(syncUserContacts.args.map(([, uid]) => uid)).to.deep.equal(['u0', 'u1', 'u2']);
		});

		it('keeps going while no three throttled mailboxes come in a row', async () => {
			iterateMailboxCandidates.callsFake(from(Array.from({ length: 20 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@corp.example` }))));
			syncUserContacts.callsFake(async (_provider: unknown, uid: string) =>
				Number(uid.slice(1)) % 3 === 2 ? outcome() : outcome({ failed: 1, error: new ExchangeError('mailbox-rate-limited', 'throttled') }),
			);

			const summary = await runContactSync();

			expect(summary.aborted).to.equal(false);
			expect(syncUserContacts.callCount).to.equal(20);
		});
	});
});
