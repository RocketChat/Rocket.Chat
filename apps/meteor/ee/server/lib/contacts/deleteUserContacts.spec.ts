import { mockModel } from '@rocket.chat/models/testing';

import { deleteUserContacts } from './deleteUserContacts';

const deleteContactsByUserId = jest.fn();
const deleteSyncStateByUserId = jest.fn();
const findContactAvatarsByUserId = jest.fn();
const deleteFromStore = jest.fn();

jest.mock('../../../../server/lib/media/file-upload', () => ({
	FileUpload: { getStoreByName: () => ({ delete: (...args: unknown[]) => deleteFromStore(...args) }) },
}));

describe('deleteUserContacts', () => {
	beforeAll(() => {
		mockModel('Contacts', { deleteByUserId: deleteContactsByUserId });
		mockModel('ExchangeContactSyncState', { deleteByUserId: deleteSyncStateByUserId });
		mockModel('Avatars', { findContactAvatarsByUserId });
	});

	beforeEach(() => {
		jest.clearAllMocks();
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
