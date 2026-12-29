import { MongoServerError } from 'mongodb';

import { ExchangeError } from '../../errors.js';
import { MAILBOX_CONCURRENCY } from '../limits.js';
import { runCalendarSync } from './runCalendarSync.js';
import type { CalendarSyncOutcome } from './syncCalendarWindow.js';

const syncCalendarWindow = jest.fn();
const applyDeferredSideEffects = jest.fn();
const getExchangeProvider = jest.fn();
const isServerSyncEnabled = jest.fn();
const getCalendarSyncWindow = jest.fn();
const candidates = jest.fn();
const acquireLease = jest.fn();
const releaseLease = jest.fn();
const findOneUserById = jest.fn();

jest.mock('@rocket.chat/models', () => ({
	ExchangeSyncLease: {
		acquireLease: (...args: unknown[]) => acquireLease(...args),
		releaseLease: (...args: unknown[]) => releaseLease(...args),
	},
	Users: { findOneById: (...args: unknown[]) => findOneUserById(...args) },
}));
jest.mock('./syncCalendarWindow.js', () => ({ syncCalendarWindow: (...args: unknown[]) => syncCalendarWindow(...args) }));
jest.mock('./applyDeferredSideEffects.js', () => ({
	applyDeferredSideEffects: (...args: unknown[]) => applyDeferredSideEffects(...args),
}));
jest.mock('../resolveMailboxes.js', () => ({ iterateMailboxCandidates: () => candidates() }));
jest.mock('../../registry.js', () => ({
	getExchangeProvider: () => getExchangeProvider(),
	getCalendarSyncWindow: (...args: unknown[]) => getCalendarSyncWindow(...args),
	isServerSyncEnabled: () => isServerSyncEnabled(),
}));
jest.mock('../limits.js', () => ({ ...jest.requireActual('../limits.js'), MAX_THROTTLED_MAILBOXES_IN_A_ROW: 3 }));

const outcome = (over: Partial<CalendarSyncOutcome> = {}): CalendarSyncOutcome => ({
	upserted: 0,
	modified: 0,
	deleted: 0,
	pruned: 0,
	changed: false,
	failed: false,
	fatal: false,
	...over,
});

const from = (items: { uid: string; mailbox?: string; utcOffset?: number }[]) =>
	async function* () {
		yield* items;
	};

const dirtyArg = (): Set<string> => applyDeferredSideEffects.mock.calls[0][0];

const deferred = () => {
	let resolve: () => void = () => undefined;
	const promise = new Promise<void>((r) => {
		resolve = r;
	});
	return { promise, resolve };
};

describe('runCalendarSync', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		isServerSyncEnabled.mockReturnValue(true);
		getCalendarSyncWindow.mockReturnValue({ start: new Date('2026-09-07T00:00:00Z'), end: new Date('2026-09-09T00:00:00Z') });
		getExchangeProvider.mockReturnValue({ id: 'ews' });
		syncCalendarWindow.mockResolvedValue(outcome());
		applyDeferredSideEffects.mockResolvedValue(undefined);
		candidates.mockImplementation(from([{ uid: 'a', mailbox: 'a@corp.example' }]));
		acquireLease.mockResolvedValue({ upsertedCount: 1, modifiedCount: 0 });
		releaseLease.mockResolvedValue({ deletedCount: 1 });
		findOneUserById.mockImplementation(async (uid: string) => ({ _id: uid }));
	});

	it('counts a user with no resolvable mailbox as skipped and syncs the rest', async () => {
		candidates.mockImplementation(from([{ uid: 'a' }, { uid: 'b', mailbox: 'b@corp.example' }]));

		const summary = await runCalendarSync();

		expect(summary).toMatchObject({ skipped: 1, mailboxes: 1 });
		expect(syncCalendarWindow).toHaveBeenCalledTimes(1);
	});

	it('skips a user deleted after the run listed them', async () => {
		candidates.mockImplementation(
			from([
				{ uid: 'a', mailbox: 'a@corp.example' },
				{ uid: 'b', mailbox: 'b@corp.example' },
			]),
		);
		findOneUserById.mockImplementation(async (uid: string) => (uid === 'a' ? null : { _id: uid }));

		const summary = await runCalendarSync();

		expect(summary).toMatchObject({ skipped: 1, mailboxes: 1 });
		expect(syncCalendarWindow).toHaveBeenCalledTimes(1);
		expect(syncCalendarWindow).toHaveBeenCalledWith(expect.anything(), 'b', 'b@corp.example', expect.anything());
	});

	it('gives each mailbox the window of its own owner', async () => {
		candidates.mockImplementation(
			from([
				{ uid: 'a', mailbox: 'a@x', utcOffset: 9 },
				{ uid: 'b', mailbox: 'b@x', utcOffset: -4 },
			]),
		);
		const windowOf = (utcOffset: number) => ({ start: new Date(2026, 8, 7, utcOffset), end: new Date(2026, 8, 9, utcOffset) });
		getCalendarSyncWindow.mockImplementation((_now: Date, utcOffset: number) => windowOf(utcOffset));

		await runCalendarSync();

		expect(syncCalendarWindow).toHaveBeenCalledWith(expect.anything(), 'a', 'a@x', windowOf(9));
		expect(syncCalendarWindow).toHaveBeenCalledWith(expect.anything(), 'b', 'b@x', windowOf(-4));
	});

	it('adds up the counters of every mailbox', async () => {
		candidates.mockImplementation(
			from([
				{ uid: 'a', mailbox: 'a@x' },
				{ uid: 'b', mailbox: 'b@x' },
			]),
		);
		syncCalendarWindow
			.mockResolvedValueOnce(outcome({ upserted: 2, deleted: 1 }))
			.mockResolvedValueOnce(outcome({ upserted: 3, pruned: 4, failed: true }));

		const summary = await runCalendarSync();

		expect(summary).toMatchObject({ upserted: 5, deleted: 1, pruned: 4, failed: 1 });
	});

	it('stops taking new mailboxes once one fails fatally', async () => {
		candidates.mockImplementation(from(Array.from({ length: 20 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@x` }))));
		syncCalendarWindow.mockResolvedValueOnce(outcome({ failed: true, fatal: true }));

		const summary = await runCalendarSync();

		expect(summary.aborted).toBe(true);
		expect(syncCalendarWindow.mock.calls.length).toBe(1);
	});

	it('stops the run at the third mailbox in a row that comes back throttled', async () => {
		candidates.mockImplementation(from(Array.from({ length: 20 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@x` }))));
		syncCalendarWindow.mockImplementation(async (_provider: unknown, uid: string) =>
			['u0', 'u1', 'u2'].includes(uid)
				? outcome({ failed: true, error: new ExchangeError('mailbox-rate-limited', 'throttled') })
				: outcome(),
		);

		const summary = await runCalendarSync();

		expect(summary.aborted).toBe(true);
		expect(syncCalendarWindow.mock.calls.map(([, uid]) => uid)).toEqual(['u0', 'u1', 'u2']);
	});

	it('keeps going while no three throttled mailboxes come in a row', async () => {
		candidates.mockImplementation(from(Array.from({ length: 20 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@x` }))));
		syncCalendarWindow.mockImplementation(async (_provider: unknown, uid: string) =>
			Number(uid.slice(1)) % 3 === 2 ? outcome() : outcome({ failed: true, error: new ExchangeError('mailbox-rate-limited', 'throttled') }),
		);

		const summary = await runCalendarSync();

		expect(summary.aborted).toBe(false);
		expect(syncCalendarWindow).toHaveBeenCalledTimes(20);
	});

	it('leaves a mailbox alone while another sync holds its lease', async () => {
		candidates.mockImplementation(
			from([
				{ uid: 'a', mailbox: 'a@x' },
				{ uid: 'b', mailbox: 'b@x' },
			]),
		);
		acquireLease.mockImplementation(async (_scope: string, uid: string) => {
			if (uid === 'a') {
				throw new MongoServerError({ code: 11000, message: 'E11000 duplicate key error' });
			}
			return { upsertedCount: 1, modifiedCount: 0 };
		});

		const summary = await runCalendarSync();

		expect(syncCalendarWindow).toHaveBeenCalledTimes(1);
		expect(syncCalendarWindow.mock.calls[0][1]).toBe('b');
		expect(summary).toMatchObject({ mailboxes: 1, skipped: 1 });
		expect(releaseLease).toHaveBeenCalledTimes(1);
		expect(releaseLease).toHaveBeenCalledWith('calendar', 'b', acquireLease.mock.calls.find(([, uid]) => uid === 'b')?.[2]);
	});

	it('releases the lease even when the mailbox sync throws', async () => {
		syncCalendarWindow.mockRejectedValue(new Error('boom'));

		await expect(runCalendarSync()).rejects.toThrow('boom');

		expect(releaseLease).toHaveBeenCalledWith('calendar', 'a', acquireLease.mock.calls[0][2]);
	});

	it('stops pulling candidates once one fails fatally, not just syncing them', async () => {
		let pulled = 0;
		candidates.mockImplementation(async function* () {
			for (let i = 0; i < 100; i++) {
				pulled++;
				yield { uid: `u${i}`, mailbox: `u${i}@x` };
			}
		});
		syncCalendarWindow.mockResolvedValueOnce(outcome({ failed: true, fatal: true }));

		await runCalendarSync();

		expect(pulled).toBeLessThan(100);
	});

	it('marks a user dirty only when something changed', async () => {
		candidates.mockImplementation(
			from([
				{ uid: 'a', mailbox: 'a@x' },
				{ uid: 'b', mailbox: 'b@x' },
			]),
		);
		syncCalendarWindow.mockResolvedValueOnce(outcome({ changed: true })).mockResolvedValueOnce(outcome({ changed: false }));

		await runCalendarSync();

		expect([...dirtyArg()]).toEqual(['a']);
	});

	it('collects a user once however many mailboxes they have', async () => {
		candidates.mockImplementation(
			from([
				{ uid: 'a', mailbox: 'one@x' },
				{ uid: 'a', mailbox: 'two@x' },
			]),
		);
		syncCalendarWindow.mockResolvedValueOnce(outcome({ changed: true })).mockResolvedValueOnce(outcome({ changed: true }));

		await runCalendarSync();

		expect(dirtyArg()).toEqual(new Set(['a']));
	});

	it('does nothing when server sync is off', async () => {
		isServerSyncEnabled.mockReturnValue(false);

		const summary = await runCalendarSync();

		expect(summary.mailboxes).toBe(0);
		expect(getExchangeProvider).not.toHaveBeenCalled();
	});

	it('returns quietly when the provider was torn down between the tick and the run', async () => {
		getExchangeProvider.mockImplementation(() => {
			throw new ExchangeError('not-configured', 'gone');
		});

		await expect(runCalendarSync()).resolves.toMatchObject({ mailboxes: 0, failed: 0 });
	});

	it('propagates any other failure of the run itself', async () => {
		getExchangeProvider.mockImplementation(() => {
			throw new ExchangeError('host-not-allowed', 'nope');
		});

		await expect(runCalendarSync()).rejects.toMatchObject({ code: 'host-not-allowed' });
	});

	it('applies the deferred side effects for what committed before the run threw', async () => {
		candidates.mockImplementation(
			from([
				{ uid: 'a', mailbox: 'a@x' },
				{ uid: 'b', mailbox: 'b@x' },
			]),
		);
		syncCalendarWindow.mockImplementation(async (_provider: unknown, uid: string) => {
			if (uid === 'b') {
				throw new Error('boom');
			}
			return outcome({ changed: true });
		});

		await expect(runCalendarSync()).rejects.toThrow('boom');
		expect(dirtyArg().has('a')).toBe(true);
	});

	it('keeps at most the configured number of mailboxes in flight at once', async () => {
		candidates.mockImplementation(from(Array.from({ length: MAILBOX_CONCURRENCY + 1 }, (_, i) => ({ uid: `u${i}`, mailbox: `u${i}@x` }))));

		const gate = deferred();
		let started = 0;
		syncCalendarWindow.mockImplementation(async () => {
			started++;
			await gate.promise;
			return outcome();
		});

		const run = runCalendarSync();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(started).toBe(MAILBOX_CONCURRENCY);

		gate.resolve();
		await run;
		expect(started).toBe(MAILBOX_CONCURRENCY + 1);
	});

	it('skips a run while the previous one is still going', async () => {
		const gate = deferred();
		syncCalendarWindow.mockImplementation(async () => {
			await gate.promise;
			return outcome({ upserted: 1 });
		});

		const first = runCalendarSync();
		const second = await runCalendarSync();

		expect(second).toMatchObject({ mailboxes: 0, upserted: 0 });

		gate.resolve();
		await expect(first).resolves.toMatchObject({ upserted: 1 });
	});
});
