import { after, before, beforeEach, describe, it, mock } from 'node:test';

import * as exchange from '@rocket.chat/exchange';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { MongoServerError } from 'mongodb';
import sinon from 'sinon';

import type { UserContactSyncOutcome } from './syncUserContacts';
import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const findOneById = sinon.stub();
const syncUserContacts = sinon.stub<[unknown, string, ...unknown[]], Promise<UserContactSyncOutcome>>();
const resolveMailbox = sinon.stub();
const getExchangeProvider = sinon.stub();
const settingsGet = sinon.stub<[string], unknown>();
const acquireLease = sinon.stub<[string, string, string, ...unknown[]], Promise<unknown>>();
const releaseLease = sinon.stub<[string, string, string, ...unknown[]], Promise<unknown>>();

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
		[findOneById, syncUserContacts, resolveMailbox, getExchangeProvider, settingsGet, acquireLease, releaseLease].forEach((stub) =>
			stub.reset(),
		);
		resolveMailbox.returns('user@corp.example');
		getExchangeProvider.returns({ id: 'ews' });
		findOneById.resolves(verified);
		syncUserContacts.resolves(outcome());
		settingsGet.returns('AR');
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

	it('syncs the mailbox resolved for the user, with the configured region', async () => {
		await syncContactsForUser('uid');

		sinon.assert.calledWithExactly(syncUserContacts, { id: 'ews' }, 'uid', 'user@corp.example', 'AR');
	});

	it('falls back to no region rather than passing undefined down', async () => {
		settingsGet.returns(undefined);

		await syncContactsForUser('uid');

		sinon.assert.calledWithExactly(syncUserContacts, { id: 'ews' }, 'uid', 'user@corp.example', '');
	});

	describe('when there is no mailbox to sync', () => {
		it('tells an unverified address apart from a user that is not there', async () => {
			resolveMailbox.returns(undefined);

			await expect(syncContactsForUser('uid')).to.be.rejected.and.eventually.have.property('code', 'email-not-verified');
			expect(syncUserContacts.called).to.be.false;
		});

		it('reports a user that no longer exists as a missing mailbox', async () => {
			findOneById.resolves(null);

			await expect(syncContactsForUser('uid')).to.be.rejected.and.eventually.have.property('code', 'mailbox-not-found');
			expect(resolveMailbox.called).to.be.false;
		});
	});

	describe('one sync per mailbox at a time', () => {
		it('refuses a second run for the same user while the first is still going', async () => {
			const first = deferred();
			syncUserContacts.onFirstCall().returns(first.promise);

			const running = syncContactsForUser('uid');

			await expect(syncContactsForUser('uid')).to.be.rejected.and.eventually.have.property('code', 'sync-in-progress');

			first.resolve(outcome());
			await running;
			expect(syncUserContacts.callCount).to.equal(1);
		});

		it('lets another user through, since the lease is on the mailbox and not on the feature', async () => {
			const first = deferred();
			syncUserContacts.onFirstCall().returns(first.promise);

			const running = syncContactsForUser('uid');

			await expect(syncContactsForUser('other')).to.eventually.not.be.undefined;

			first.resolve(outcome());
			await running;
		});

		it('releases the lease after a failed run, so a retry is not locked out by it', async () => {
			syncUserContacts.onFirstCall().rejects(new Error('transport died'));

			await expect(syncContactsForUser('uid')).to.be.rejectedWith('transport died');
			await expect(syncContactsForUser('uid')).to.eventually.not.be.undefined;
		});

		it('does not take the lease when the mailbox could not be resolved', async () => {
			resolveMailbox.onFirstCall().returns(undefined);

			await expect(syncContactsForUser('uid')).to.be.rejected.and.eventually.have.property('code', 'email-not-verified');
			expect(acquireLease.called).to.be.false;
			await expect(syncContactsForUser('uid')).to.eventually.not.be.undefined;
		});
	});
});
