import { before, beforeEach, describe, it, mock } from 'node:test';

import { ExchangeError } from '@rocket.chat/exchange';
import type { ContactFolder, IExchangeProvider } from '@rocket.chat/exchange';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const sandbox = sinon.createSandbox();
const deleteImportedByFolder = sandbox.stub<unknown[], Promise<unknown>>();
const findFolderIdsByUserId = sandbox.stub<unknown[], Promise<unknown>>();
const deleteByUserIdAndFolders = sandbox.stub<unknown[], Promise<unknown>>();
const syncContactFolder = sandbox.stub<unknown[], Promise<unknown>>();
const deleteFolderContactAvatars = sandbox.stub<unknown[], Promise<unknown>>();
const clearLastSyncByUserId = sandbox.stub();
const UID = 'uid';
const MAILBOX = 'user@corp.example';
const REGION = 'AR';

const outcome = (over: Record<string, unknown> = {}) => ({
	upserted: 0,
	modified: 0,
	deleted: 0,
	pruned: 0,
	failed: false,
	fatal: false,
	...over,
});

const providerListing = (id: 'graph' | 'ews', folders: ContactFolder[], complete = true): IExchangeProvider =>
	({
		id,
		capabilities: { supportsWebhooks: false, syncsFavorites: id === 'ews' },
		testConnection: sinon.stub(),
		listContactFolders: sinon.stub().callsFake(async () => ({ folders, complete })),
	}) as unknown as IExchangeProvider;

const folder = (id: string): ContactFolder => ({ id, displayName: id });

describe('syncUserContacts', () => {
	let syncUserContacts: (typeof import('./syncUserContacts'))['syncUserContacts'];

	before(() => {
		mockModel('Contacts', { deleteImportedByFolder });
		mockModel('ExchangeContactSyncState', {
			findFolderIdsByUserId,
			deleteByUserIdAndFolders,
			clearLastSyncByUserId,
		});
		mock.module('./syncContactFolder', { exports: { syncContactFolder } });
		mock.module('./contactAvatars', { exports: { deleteFolderContactAvatars } });
		({ syncUserContacts } = requireFresh<typeof import('./syncUserContacts')>(require, './syncUserContacts'));
	});

	beforeEach(() => {
		sandbox.reset();
		findFolderIdsByUserId.resolves([]);
		deleteImportedByFolder.resolves({ deletedCount: 0 });
		deleteByUserIdAndFolders.resolves({ deletedCount: 0 });
		deleteFolderContactAvatars.resolves(undefined);
		syncContactFolder.resolves(outcome());
	});

	describe('walking the mailbox folders', () => {
		it('syncs every folder the mailbox lists and adds up what each one did', async () => {
			const provider = providerListing('graph', [folder('default'), folder('Suppliers')]);
			syncContactFolder
				.onFirstCall()
				.resolves(outcome({ upserted: 2, pruned: 1 }))
				.onSecondCall()
				.resolves(outcome({ modified: 3 }));

			const summary = await syncUserContacts(provider, UID, MAILBOX, REGION);

			expect(syncContactFolder.callCount).to.equal(2);
			expect(summary).to.deep.include({ folders: 2, upserted: 2, modified: 3, pruned: 1, failed: 0, fatal: false });
		});

		it('counts a failed folder without giving up on the rest', async () => {
			const provider = providerListing('graph', [folder('default'), folder('Suppliers')]);
			syncContactFolder
				.onFirstCall()
				.resolves(outcome({ failed: true }))
				.onSecondCall()
				.resolves(outcome({ upserted: 1 }));

			const summary = await syncUserContacts(provider, UID, MAILBOX, REGION);

			expect(summary).to.deep.include({ failed: 1, upserted: 1, fatal: false });
		});

		it('stops at a fatal folder, since whatever broke it breaks every other folder the same way', async () => {
			const provider = providerListing('graph', [folder('default'), folder('Suppliers')]);
			syncContactFolder.onFirstCall().resolves(outcome({ failed: true, fatal: true }));

			const summary = await syncUserContacts(provider, UID, MAILBOX, REGION);

			expect(syncContactFolder.callCount).to.equal(1);
			expect(deleteImportedByFolder.called).to.be.false;
			expect(summary.fatal).to.equal(true);
		});

		it('leaves the rest of a throttled mailbox for the next run, without stopping the run', async () => {
			findFolderIdsByUserId.resolves(['default', 'Suppliers', 'Gone']);
			const provider = providerListing('graph', [folder('default'), folder('Suppliers')]);
			syncContactFolder.onFirstCall().resolves(outcome({ failed: true, error: new ExchangeError('mailbox-rate-limited', 'x') }));

			const summary = await syncUserContacts(provider, UID, MAILBOX, REGION);

			expect(syncContactFolder.callCount).to.equal(1);
			expect(deleteImportedByFolder.called).to.be.false;
			sinon.assert.calledWithExactly(clearLastSyncByUserId, UID);
			expect(summary).to.deep.include({ failed: 1, fatal: false });
		});
	});

	describe('folders that stopped being listed', () => {
		it('leaves everything alone while every known folder is still there', async () => {
			findFolderIdsByUserId.resolves(['default']);

			await syncUserContacts(providerListing('graph', [folder('default')]), UID, MAILBOX, REGION);

			expect(deleteImportedByFolder.called).to.be.false;
			expect(deleteByUserIdAndFolders.called).to.be.false;
		});

		it('drops the contacts of a folder the user deleted in Outlook', async () => {
			findFolderIdsByUserId.resolves(['default', 'Suppliers']);

			await syncUserContacts(providerListing('graph', [folder('default')]), UID, MAILBOX, REGION);

			sinon.assert.calledWithExactly(deleteImportedByFolder, UID, 'Suppliers');
			sinon.assert.calledWithExactly(deleteByUserIdAndFolders, UID, ['Suppliers']);
		});

		it('deletes the avatars of a vanished folder before its contacts, which are how the photos are found', async () => {
			findFolderIdsByUserId.resolves(['Suppliers']);

			await syncUserContacts(providerListing('graph', []), UID, MAILBOX, REGION);

			sinon.assert.calledWithExactly(deleteFolderContactAvatars, UID, 'Suppliers');
			sinon.assert.callOrder(deleteFolderContactAvatars, deleteImportedByFolder);
		});

		it('keeps a folder the listing never reached, which is not the same as one the user deleted', async () => {
			findFolderIdsByUserId.resolves(['default', 'Suppliers']);

			await syncUserContacts(providerListing('graph', [folder('default')], false), UID, MAILBOX, REGION);

			expect(deleteImportedByFolder.called).to.be.false;
			expect(deleteByUserIdAndFolders.called).to.be.false;
		});
	});
});
