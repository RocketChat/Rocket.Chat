import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const deleteContactsByUserId = sinon.stub();
const deleteSyncStateByUserId = sinon.stub();
const deleteUserContactAvatars = sinon.stub<[string], Promise<void>>();

describe('deleteUserContacts', () => {
	let deleteUserContacts: (typeof import('./deleteUserContacts'))['deleteUserContacts'];

	before(async () => {
		mock.module('@rocket.chat/exchange', { exports: { deleteUserContactAvatars } });
		mockModel('Contacts', { deleteByUserId: deleteContactsByUserId });
		mockModel('ExchangeContactSyncState', { deleteByUserId: deleteSyncStateByUserId });
		({ deleteUserContacts } = await import('./deleteUserContacts'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		deleteContactsByUserId.resetHistory();
		deleteSyncStateByUserId.resetHistory();
		deleteUserContactAvatars.reset();
	});

	it('deletes the contacts and sync state before their avatars, and reports avatars that could not be deleted', async () => {
		const error = new Error('Could not delete every contact avatar of a deleted user');
		deleteUserContactAvatars.rejects(error);

		await expect(deleteUserContacts('uid')).to.be.rejectedWith(error);

		sinon.assert.calledWithExactly(deleteContactsByUserId, 'uid');
		sinon.assert.calledWithExactly(deleteSyncStateByUserId, 'uid');
		sinon.assert.calledWithExactly(deleteUserContactAvatars, 'uid');
		sinon.assert.callOrder(deleteContactsByUserId, deleteSyncStateByUserId, deleteUserContactAvatars);
	});
});
