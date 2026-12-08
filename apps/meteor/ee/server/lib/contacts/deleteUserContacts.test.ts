import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../../tests/mocks/utils/requireFresh';

const deleteContactsByUserId = sinon.stub();
const deleteSyncStateByUserId = sinon.stub();
const findContactAvatarsByUserId = sinon.stub();
const deleteFromStore = sinon.stub<[string], Promise<void>>();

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
		deleteContactsByUserId.resetHistory();
		deleteSyncStateByUserId.resetHistory();
		findContactAvatarsByUserId.resetHistory();
		deleteFromStore.resetHistory();
		findContactAvatarsByUserId.returns([
			{ _id: 'unreachable', store: 'AmazonS3:Avatars' },
			{ _id: 'reachable', store: 'GridFS:Avatars' },
		]);
	});

	it('deletes the contacts and sync state, tries every avatar, and then reports the one that could not be deleted', async () => {
		const error = new Error('network down');
		deleteFromStore.callsFake(async (id: string) => {
			if (id === 'unreachable') {
				throw error;
			}
		});

		await expect(deleteUserContacts('uid')).to.be.rejected.and.eventually.have.property('cause', error);

		sinon.assert.calledWithExactly(deleteContactsByUserId, 'uid');
		sinon.assert.calledWithExactly(deleteSyncStateByUserId, 'uid');
		sinon.assert.calledWithExactly(findContactAvatarsByUserId, 'uid', { projection: { _id: 1, store: 1 } });
		sinon.assert.callOrder(deleteContactsByUserId, findContactAvatarsByUserId);
		sinon.assert.calledWithExactly(deleteFromStore, 'unreachable');
		sinon.assert.calledWithExactly(deleteFromStore, 'reachable');
	});
});
