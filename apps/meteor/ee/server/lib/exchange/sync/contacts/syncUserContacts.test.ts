import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ExchangeError } from '@rocket.chat/exchange';
import type { ContactFolder, IExchangeProvider } from '@rocket.chat/exchange';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const deleteImportedByFolder = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const findFolderIdsByUserId = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const deleteByUserIdAndFolders = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const syncContactFolder = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const deleteFolderContactAvatars = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const clearLastSyncByUserId = mocks.fn();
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
		testConnection: mocks.fn(),
		listContactFolders: mocks.fn(async () => ({ folders, complete })),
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

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mocks.clearAllMocks();
		findFolderIdsByUserId.mockResolvedValue([]);
		deleteImportedByFolder.mockResolvedValue({ deletedCount: 0 });
		deleteByUserIdAndFolders.mockResolvedValue({ deletedCount: 0 });
		deleteFolderContactAvatars.mockResolvedValue(undefined);
		syncContactFolder.mockResolvedValue(outcome());
	});

	describe('walking the mailbox folders', () => {
		it('syncs every folder the mailbox lists and adds up what each one did', async () => {
			const provider = providerListing('graph', [folder('default'), folder('Suppliers')]);
			syncContactFolder.mockResolvedValueOnce(outcome({ upserted: 2, pruned: 1 })).mockResolvedValueOnce(outcome({ modified: 3 }));

			const summary = await syncUserContacts(provider, UID, MAILBOX, REGION);

			expect(syncContactFolder).toHaveBeenCalledTimes(2);
			expect(summary).toMatchObject({ folders: 2, upserted: 2, modified: 3, pruned: 1, failed: 0, fatal: false });
		});

		it('counts a failed folder without giving up on the rest', async () => {
			const provider = providerListing('graph', [folder('default'), folder('Suppliers')]);
			syncContactFolder.mockResolvedValueOnce(outcome({ failed: true })).mockResolvedValueOnce(outcome({ upserted: 1 }));

			const summary = await syncUserContacts(provider, UID, MAILBOX, REGION);

			expect(summary).toMatchObject({ failed: 1, upserted: 1, fatal: false });
		});

		it('stops at a fatal folder, since whatever broke it breaks every other folder the same way', async () => {
			const provider = providerListing('graph', [folder('default'), folder('Suppliers')]);
			syncContactFolder.mockResolvedValueOnce(outcome({ failed: true, fatal: true }));

			const summary = await syncUserContacts(provider, UID, MAILBOX, REGION);

			expect(syncContactFolder).toHaveBeenCalledTimes(1);
			expect(deleteImportedByFolder).not.toHaveBeenCalled();
			expect(summary.fatal).toBe(true);
		});

		it('leaves the rest of a throttled mailbox for the next run, without stopping the run', async () => {
			findFolderIdsByUserId.mockResolvedValue(['default', 'Suppliers', 'Gone']);
			const provider = providerListing('graph', [folder('default'), folder('Suppliers')]);
			syncContactFolder.mockResolvedValueOnce(outcome({ failed: true, error: new ExchangeError('mailbox-rate-limited', 'x') }));

			const summary = await syncUserContacts(provider, UID, MAILBOX, REGION);

			expect(syncContactFolder).toHaveBeenCalledTimes(1);
			expect(deleteImportedByFolder).not.toHaveBeenCalled();
			expect(clearLastSyncByUserId).toHaveBeenCalledWith(UID);
			expect(summary).toMatchObject({ failed: 1, fatal: false });
		});
	});

	describe('folders that stopped being listed', () => {
		it('leaves everything alone while every known folder is still there', async () => {
			findFolderIdsByUserId.mockResolvedValue(['default']);

			await syncUserContacts(providerListing('graph', [folder('default')]), UID, MAILBOX, REGION);

			expect(deleteImportedByFolder).not.toHaveBeenCalled();
			expect(deleteByUserIdAndFolders).not.toHaveBeenCalled();
		});

		it('drops the contacts of a folder the user deleted in Outlook', async () => {
			findFolderIdsByUserId.mockResolvedValue(['default', 'Suppliers']);

			await syncUserContacts(providerListing('graph', [folder('default')]), UID, MAILBOX, REGION);

			expect(deleteImportedByFolder).toHaveBeenCalledWith(UID, 'Suppliers');
			expect(deleteByUserIdAndFolders).toHaveBeenCalledWith(UID, ['Suppliers']);
		});

		it('deletes the avatars of a vanished folder before its contacts, which are how the photos are found', async () => {
			findFolderIdsByUserId.mockResolvedValue(['Suppliers']);

			await syncUserContacts(providerListing('graph', []), UID, MAILBOX, REGION);

			expect(deleteFolderContactAvatars).toHaveBeenCalledWith(UID, 'Suppliers');
			expect(deleteFolderContactAvatars.mock.invocationCallOrder[0]).toBeLessThan(deleteImportedByFolder.mock.invocationCallOrder[0]);
		});

		it('keeps a folder the listing never reached, which is not the same as one the user deleted', async () => {
			findFolderIdsByUserId.mockResolvedValue(['default', 'Suppliers']);

			await syncUserContacts(providerListing('graph', [folder('default')], false), UID, MAILBOX, REGION);

			expect(deleteImportedByFolder).not.toHaveBeenCalled();
			expect(deleteByUserIdAndFolders).not.toHaveBeenCalled();
		});
	});
});
