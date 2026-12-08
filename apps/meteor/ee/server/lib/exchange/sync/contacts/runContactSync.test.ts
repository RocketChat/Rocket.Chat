import { after, before, beforeEach, describe, it, mock } from 'node:test';

import * as exchange from '@rocket.chat/exchange';
import * as syncLimits from '@rocket.chat/exchange/dist/sync/limits';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';
import { MongoServerError } from 'mongodb';

import type { UserContactSyncOutcome } from './syncUserContacts';
import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const { ExchangeError, MAILBOX_CONCURRENCY } = exchange;

const mocks = new ModuleMocker(globalThis);
const syncUserContacts = mocks.fn<(provider: unknown, uid: string, ...rest: unknown[]) => Promise<UserContactSyncOutcome>>();
const getExchangeProvider = mocks.fn();
const isServerSyncEnabled = mocks.fn();
const iterateMailboxCandidates = mocks.fn();
const hasSyncedSince = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const findOneUserById = mocks.fn<(uid: string) => Promise<{ _id: string } | null>>();
const settingsGet = mocks.fn<(key: string) => unknown>();
const acquireLease = mocks.fn<(scope: string, uid: string, token: string, ...rest: unknown[]) => Promise<unknown>>();
const releaseLease = mocks.fn<(scope: string, uid: string, token: string, ...rest: unknown[]) => Promise<unknown>>();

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
	settingsGet.mockImplementation((key: string) => values[key]);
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
		mocks.clearAllMocks();
		isServerSyncEnabled.mockReturnValue(true);
		getExchangeProvider.mockReturnValue({ id: 'ews' });
		syncUserContacts.mockResolvedValue(outcome());
		hasSyncedSince.mockResolvedValue(false);
		findOneUserById.mockImplementation(async (uid: string) => ({ _id: uid }));
		iterateMailboxCandidates.mockImplementation(from([{ uid: 'a', mailbox: 'a@corp.example' }]));
		settingsOf();
		leases.clear();
		acquireLease.mockImplementation(async (scope: string, uid: string, token: string) => {
			if (leases.has(`${scope}:${uid}`)) {
				throw new MongoServerError({ code: 11000, message: 'E11000 duplicate key error' });
			}
			leases.set(`${scope}:${uid}`, token);
			return { upsertedCount: 1, modifiedCount: 0 };
		});
		releaseLease.mockImplementation(async (scope: string, uid: string, token: string) => {
			if (leases.get(`${scope}:${uid}`) !== token) {
				return { deletedCount: 0 };
			}
			leases.delete(`${scope}:${uid}`);
			return { deletedCount: 1 };
		});
	});

	describe('whether the run happens at all', () => {
		it('does nothing while the server does not own the sync', async () => {
			isServerSyncEnabled.mockReturnValue(false);

			await expect(runContactSync()).resolves.toMatchObject({ mailboxes: 0 });
			expect(iterateMailboxCandidates).not.toHaveBeenCalled();
		});

		it('does nothing while contact sync is off, even with the server sync on', async () => {
			settingsOf({ Exchange_Contacts_Sync_Enabled: false });

			await expect(runContactSync()).resolves.toMatchObject({ mailboxes: 0 });
			expect(iterateMailboxCandidates).not.toHaveBeenCalled();
		});

		it('stays quiet when the connection is not configured yet', async () => {
			getExchangeProvider.mockImplementation(() => {
				throw new ExchangeError('not-configured', 'no credentials');
			});

			await expect(runContactSync()).resolves.toMatchObject({ mailboxes: 0 });
		});

		it('lets any other failure out, so a broken run is not read as an empty one', async () => {
			getExchangeProvider.mockImplementation(() => {
				throw new ExchangeError('host-not-allowed', 'blocked');
			});

			await expect(runContactSync()).rejects.toMatchObject({ code: 'host-not-allowed' });
		});

		it('skips a second run while the first is still going', async () => {
			const first = deferred();
			syncUserContacts.mockReturnValueOnce(first.promise);

			const running = runContactSync();

			await expect(runContactSync()).resolves.toMatchObject({ mailboxes: 0 });

			first.resolve(outcome());
			await running;
			expect(syncUserContacts).toHaveBeenCalledTimes(1);
		});
	});

	describe('choosing the mailboxes', () => {
		it('counts a user with no resolvable mailbox as skipped and syncs the rest', async () => {
			iterateMailboxCandidates.mockImplementation(from([{ uid: 'a' }, { uid: 'b', mailbox: 'b@corp.example' }]));

			const summary = await runContactSync();

			expect(summary).toMatchObject({ skipped: 1, mailboxes: 1 });
			expect(syncUserContacts).toHaveBeenCalledTimes(1);
		});

		it('skips a user deleted after the run listed them', async () => {
			iterateMailboxCandidates.mockImplementation(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			findOneUserById.mockImplementation(async (uid: string) => (uid === 'a' ? null : { _id: uid }));

			const summary = await runContactSync();

			expect(summary).toMatchObject({ skipped: 1, mailboxes: 1 });
			expect(syncUserContacts).toHaveBeenCalledTimes(1);
			expect(syncUserContacts).toHaveBeenCalledWith(expect.anything(), 'b', 'b@corp.example', 'AR');
		});

		it('leaves a mailbox alone until its interval has gone by', async () => {
			iterateMailboxCandidates.mockImplementation(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			hasSyncedSince.mockResolvedValueOnce(true);

			const summary = await runContactSync();

			expect(summary).toMatchObject({ notDue: 1, mailboxes: 1 });
		});

		it('leaves a mailbox alone while another sync holds its lease', async () => {
			iterateMailboxCandidates.mockImplementation(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			leases.set('contacts:a', 'held-elsewhere');

			const summary = await runContactSync();

			expect(syncUserContacts).toHaveBeenCalledTimes(1);
			expect(syncUserContacts.mock.calls[0][2]).toBe('b@corp.example');
			expect(summary).toMatchObject({ mailboxes: 1, skipped: 1 });
			expect(leases.get('contacts:a')).toBe('held-elsewhere');
		});

		it('takes a lease of its own, so a calendar sync of the same user does not hold it back', async () => {
			leases.set('calendar:a', 'held-by-calendar');

			const summary = await runContactSync();

			expect(summary).toMatchObject({ mailboxes: 1, skipped: 0 });
		});

		it('releases the lease once the run is over, so the next one is not locked out', async () => {
			await runContactSync();

			expect(releaseLease).toHaveBeenCalledWith('contacts', 'a', acquireLease.mock.calls[0][2]);
			expect(leases.has('contacts:a')).toBe(false);
		});

		it('passes the configured region down to every mailbox', async () => {
			await runContactSync();

			expect(syncUserContacts).toHaveBeenCalledWith({ id: 'ews' }, 'a', 'a@corp.example', 'AR');
		});

		it('falls back to no region rather than passing undefined down', async () => {
			settingsOf({ Exchange_Contacts_Default_Region: undefined });

			await runContactSync();

			expect(syncUserContacts).toHaveBeenCalledWith({ id: 'ews' }, 'a', 'a@corp.example', '');
		});

		it('never has more mailboxes open than the concurrency allows', async () => {
			const mailboxes = Array.from({ length: MAILBOX_CONCURRENCY + 3 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@corp.example` }));
			iterateMailboxCandidates.mockImplementation(from(mailboxes));

			let open = 0;
			let peak = 0;
			syncUserContacts.mockImplementation(async () => {
				open++;
				peak = Math.max(peak, open);
				await Promise.resolve();
				open--;

				return outcome();
			});

			await runContactSync();

			expect(peak).toBeLessThanOrEqual(MAILBOX_CONCURRENCY);
			expect(syncUserContacts).toHaveBeenCalledTimes(mailboxes.length);
		});
	});

	describe('adding up the run', () => {
		it('adds up the counters of every mailbox', async () => {
			iterateMailboxCandidates.mockImplementation(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			syncUserContacts
				.mockResolvedValueOnce(outcome({ folders: 2, upserted: 3, pruned: 1 }))
				.mockResolvedValueOnce(outcome({ folders: 1, modified: 4, deleted: 2, failed: 1 }));

			const summary = await runContactSync();

			expect(summary).toMatchObject({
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
			iterateMailboxCandidates.mockImplementation(
				from([
					{ uid: 'a', mailbox: 'a@corp.example' },
					{ uid: 'b', mailbox: 'b@corp.example' },
				]),
			);
			syncUserContacts.mockResolvedValueOnce(outcome({ fatal: true, failed: 1 }));

			const summary = await runContactSync();

			expect(summary.aborted).toBe(true);
			expect(syncUserContacts.mock.calls.length).toEqual(1);
		});

		it('stops opening mailboxes at the third in a row that comes back throttled', async () => {
			iterateMailboxCandidates.mockImplementation(
				from(Array.from({ length: 20 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@corp.example` }))),
			);
			syncUserContacts.mockImplementation(async (_provider: unknown, uid: string) =>
				['u0', 'u1', 'u2'].includes(uid)
					? outcome({ failed: 1, error: new ExchangeError('mailbox-rate-limited', 'throttled') })
					: outcome(),
			);

			const summary = await runContactSync();

			expect(summary.aborted).toBe(true);
			expect(syncUserContacts.mock.calls.map(([, uid]) => uid)).toEqual(['u0', 'u1', 'u2']);
		});

		it('keeps going while no three throttled mailboxes come in a row', async () => {
			iterateMailboxCandidates.mockImplementation(
				from(Array.from({ length: 20 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@corp.example` }))),
			);
			syncUserContacts.mockImplementation(async (_provider: unknown, uid: string) =>
				Number(uid.slice(1)) % 3 === 2 ? outcome() : outcome({ failed: 1, error: new ExchangeError('mailbox-rate-limited', 'throttled') }),
			);

			const summary = await runContactSync();

			expect(summary.aborted).toBe(false);
			expect(syncUserContacts).toHaveBeenCalledTimes(20);
		});
	});
});
