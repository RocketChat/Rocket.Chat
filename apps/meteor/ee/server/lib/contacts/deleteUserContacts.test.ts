import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const deleteContactsByUserId = mocks.fn();
const deleteSyncStateByUserId = mocks.fn();
const findContactAvatarsByUserId = mocks.fn();
const deleteFromStore = mocks.fn<(id: string) => Promise<void>>();

describe('deleteUserContacts', () => {
	let deleteUserContacts: (typeof import('./deleteUserContacts'))['deleteUserContacts'];

	before(() => {
		mock.module('../../../../server/lib/media/file-upload', {
			exports: {
				FileUpload: { getStoreByName: () => ({ delete: deleteFromStore }) },
			},
		});
		mockModel('Contacts', { deleteByUserId: deleteContactsByUserId });
		mockModel('ExchangeContactSyncState', { deleteByUserId: deleteSyncStateByUserId });
		mockModel('Avatars', { findContactAvatarsByUserId });
		({ deleteUserContacts } = requireFresh<typeof import('./deleteUserContacts')>(require, './deleteUserContacts'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mocks.clearAllMocks();
		findContactAvatarsByUserId.mockReturnValue([
			{ _id: 'unreachable', store: 'AmazonS3:Avatars' },
			{ _id: 'reachable', store: 'GridFS:Avatars' },
		]);
	});

	it('deletes the contacts and sync state, tries every avatar, and then reports the one that could not be deleted', async () => {
		const error = new Error('network down');
		deleteFromStore.mockImplementation(async (id: string) => {
			if (id === 'unreachable') {
				throw error;
			}
		});

		await expect(deleteUserContacts('uid')).rejects.toMatchObject({ cause: error });

		expect(deleteContactsByUserId).toHaveBeenCalledWith('uid');
		expect(deleteSyncStateByUserId).toHaveBeenCalledWith('uid');
		expect(findContactAvatarsByUserId).toHaveBeenCalledWith('uid', { projection: { _id: 1, store: 1 } });
		expect(findContactAvatarsByUserId.mock.invocationCallOrder[0]).toBeGreaterThan(deleteContactsByUserId.mock.invocationCallOrder[0]);
		expect(deleteFromStore).toHaveBeenCalledWith('unreachable');
		expect(deleteFromStore).toHaveBeenCalledWith('reachable');
	});
});
