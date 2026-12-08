import { after, before, beforeEach, describe, it, mock } from 'node:test';

import * as exchange from '@rocket.chat/exchange';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';
import { MongoServerError } from 'mongodb';

import type { UserContactSyncOutcome } from './syncUserContacts';
import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const findOneById = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const syncUserContacts = mocks.fn<(provider: unknown, uid: string, ...rest: unknown[]) => Promise<UserContactSyncOutcome>>();
const resolveMailbox = mocks.fn();
const getExchangeProvider = mocks.fn();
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

const verified = { _id: 'uid', emails: [{ address: 'user@corp.example', verified: true }] };

const deferred = () => {
	let resolve: (value: UserContactSyncOutcome) => void = () => undefined;
	const promise = new Promise<UserContactSyncOutcome>((r) => {
		resolve = r;
	});

	return { promise, resolve };
};

describe('syncContactsForUser', () => {
	let syncContactsForUser: (typeof import('./syncContactsForUser'))['syncContactsForUser'];

	before(() => {
		mockModel('Users', { findOneById });
		mockModel('ExchangeSyncLease', {
			acquireLease,
			releaseLease,
		});
		mock.module('./syncUserContacts', { exports: { syncUserContacts } });
		mock.module('../../../../../../server/settings', { exports: { settings: { get: settingsGet } } });
		mock.module('@rocket.chat/exchange', {
			exports: {
				...exchange,
				resolveMailbox,
				getExchangeProvider,
			},
		});
		({ syncContactsForUser } = requireFresh<typeof import('./syncContactsForUser')>(require, './syncContactsForUser'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mocks.clearAllMocks();
		resolveMailbox.mockReturnValue('user@corp.example');
		getExchangeProvider.mockReturnValue({ id: 'ews' });
		findOneById.mockResolvedValue(verified);
		syncUserContacts.mockResolvedValue(outcome());
		settingsGet.mockReturnValue('AR');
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

	it('syncs the mailbox resolved for the user, with the configured region', async () => {
		await syncContactsForUser('uid');

		expect(syncUserContacts).toHaveBeenCalledWith({ id: 'ews' }, 'uid', 'user@corp.example', 'AR');
	});

	it('falls back to no region rather than passing undefined down', async () => {
		settingsGet.mockReturnValue(undefined);

		await syncContactsForUser('uid');

		expect(syncUserContacts).toHaveBeenCalledWith({ id: 'ews' }, 'uid', 'user@corp.example', '');
	});

	describe('when there is no mailbox to sync', () => {
		it('tells an unverified address apart from a user that is not there', async () => {
			resolveMailbox.mockReturnValue(undefined);

			await expect(syncContactsForUser('uid')).rejects.toMatchObject({ code: 'email-not-verified' });
			expect(syncUserContacts).not.toHaveBeenCalled();
		});

		it('reports a user that no longer exists as a missing mailbox', async () => {
			findOneById.mockResolvedValue(null);

			await expect(syncContactsForUser('uid')).rejects.toMatchObject({ code: 'mailbox-not-found' });
			expect(resolveMailbox).not.toHaveBeenCalled();
		});
	});

	describe('one sync per mailbox at a time', () => {
		it('refuses a second run for the same user while the first is still going', async () => {
			const first = deferred();
			syncUserContacts.mockReturnValueOnce(first.promise);

			const running = syncContactsForUser('uid');

			await expect(syncContactsForUser('uid')).rejects.toMatchObject({ code: 'sync-in-progress' });

			first.resolve(outcome());
			await running;
			expect(syncUserContacts).toHaveBeenCalledTimes(1);
		});

		it('lets another user through, since the lease is on the mailbox and not on the feature', async () => {
			const first = deferred();
			syncUserContacts.mockReturnValueOnce(first.promise);

			const running = syncContactsForUser('uid');

			await expect(syncContactsForUser('other')).resolves.toBeDefined();

			first.resolve(outcome());
			await running;
		});

		it('releases the lease after a failed run, so a retry is not locked out by it', async () => {
			syncUserContacts.mockRejectedValueOnce(new Error('transport died'));

			await expect(syncContactsForUser('uid')).rejects.toThrow('transport died');
			await expect(syncContactsForUser('uid')).resolves.toBeDefined();
		});

		it('does not take the lease when the mailbox could not be resolved', async () => {
			resolveMailbox.mockReturnValueOnce(undefined);

			await expect(syncContactsForUser('uid')).rejects.toMatchObject({ code: 'email-not-verified' });
			expect(acquireLease).not.toHaveBeenCalled();
			await expect(syncContactsForUser('uid')).resolves.toBeDefined();
		});
	});
});
