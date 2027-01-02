import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

// Create stubs for dependencies
const stubs = {
	findOneUserById: sinon.stub(),
	updateUsernameAndMessageOfMentionByIdAndOldUsername: sinon.stub(),
	updateUsernameOfEditByUserId: sinon.stub(),
	updateAllUsernamesByUserId: sinon.stub(),
	updateDirectNameAndFnameByName: sinon.stub(),
	updateUserReferences: sinon.stub(),
	updateHistoryReferences: sinon.stub(),
	setUsername: sinon.stub(),
	setRealName: sinon.stub(),
	validateName: sinon.stub(),
	FileUpload: sinon.stub(),
	updateIntegrationsUsername: sinon.stub(),
	notifyOnIntegrationChangedByChannels: sinon.stub(),
	notifyOnSubscriptionChangedByNameAndRoomType: sinon.stub(),
	notifyOnSubscriptionChangedByUserId: sinon.stub(),
	notifyOnRoomChangedByUsernamesOrUids: sinon.stub(),
	findByMention: sinon.stub(),
	replaceUsername: sinon.stub(),
	replaceMutedUsername: sinon.stub(),
	replaceUsernameOfUserByUserId: sinon.stub(),
	setUserUsernameByUserId: sinon.stub(),
	replaceUsernameOfAgentByUserId: sinon.stub(),
	getStore: sinon.stub(),
};

let saveUserIdentity: any;

describe('Users - saveUserIdentity', () => {
	before(async () => {
		mock.module('../media/file-upload', {
			exports: {
				FileUpload: { getStore: stubs.getStore },
			},
		});
		mock.module('./setUsername', {
			exports: {
				_setUsername: stubs.setUsername,
				_setUsernameWithSession: () => stubs.setUsername,
			},
		});
		mock.module('../notifyListener', {
			exports: {
				notifyOnIntegrationChangedByChannels: stubs.notifyOnIntegrationChangedByChannels,
				notifyOnRoomChangedByUsernamesOrUids: stubs.notifyOnRoomChangedByUsernamesOrUids,
				notifyOnSubscriptionChangedByUserId: stubs.notifyOnSubscriptionChangedByUserId,
				notifyOnSubscriptionChangedByNameAndRoomType: stubs.notifyOnSubscriptionChangedByNameAndRoomType,
			},
		});
		mock.module('./setRealName', {
			exports: {
				setRealName: stubs.setRealName,
			},
		});
		mock.module('../rooms/updateGroupDMsName', {
			exports: {
				updateGroupDMsName: sinon.stub(),
			},
		});
		mock.module('../shared/validateName', {
			exports: {
				validateName: stubs.validateName,
			},
		});
		({ saveUserIdentity } = await import('./saveUserIdentity'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Users', { findOneById: stubs.findOneUserById });
		mockModel('Messages', {
			updateUsernameAndMessageOfMentionByIdAndOldUsername: stubs.updateUsernameAndMessageOfMentionByIdAndOldUsername,
			updateUsernameOfEditByUserId: stubs.updateUsernameOfEditByUserId,
			updateAllUsernamesByUserId: stubs.updateAllUsernamesByUserId,
			findByMention: stubs.findByMention,
		});
		mockModel('Rooms', {
			replaceUsername: stubs.replaceUsername,
			replaceMutedUsername: stubs.replaceMutedUsername,
			replaceUsernameOfUserByUserId: stubs.replaceUsernameOfUserByUserId,
		});
		mockModel('Subscriptions', {
			updateDirectNameAndFnameByName: stubs.updateDirectNameAndFnameByName,
			setUserUsernameByUserId: stubs.setUserUsernameByUserId,
		});
		mockModel('LivechatDepartmentAgents', {
			replaceUsernameOfAgentByUserId: stubs.replaceUsernameOfAgentByUserId,
		});
		mockModel('VideoConference', { updateUserReferences: stubs.updateUserReferences });
		mockModel('CallHistory', { updateUserReferences: stubs.updateHistoryReferences });
		mockModel('Integrations', { updateUsername: stubs.updateIntegrationsUsername });
	});

	beforeEach(() => {
		// Reset stubs before each test
		Object.values(stubs).forEach((stub) => stub.reset());
	});

	it('should return false if _id is not provided', async () => {
		const result = await saveUserIdentity({ _id: undefined });

		expect(stubs.findOneUserById.called).to.be.false;
		expect(result).to.be.false;
	});

	it('should return false if user does not exist', async () => {
		stubs.findOneUserById.returns(undefined);
		const result = await saveUserIdentity({ _id: 'valid_id' });

		expect(stubs.findOneUserById.calledWith('valid_id')).to.be.true;
		expect(result).to.be.false;
	});

	it('should return false if username is not allowed', async () => {
		stubs.findOneUserById.returns({ username: 'oldUsername' });
		stubs.validateName.returns(false);
		const result = await saveUserIdentity({ _id: 'valid_id', username: 'admin' });

		expect(stubs.validateName.calledWith('admin')).to.be.true;
		expect(result).to.be.false;
	});

	it('should return false if username is invalid or unavailable', async () => {
		stubs.findOneUserById.returns({ username: 'oldUsername' });
		stubs.validateName.returns(true);
		stubs.setUsername.returns(false);
		const result = await saveUserIdentity({ _id: 'valid_id', username: 'invalidUsername' });

		expect(stubs.validateName.calledWith('invalidUsername')).to.be.true;
		expect(stubs.setUsername.calledWith('valid_id', 'invalidUsername', { username: 'oldUsername' })).to.be.true;
		expect(result).to.be.false;
	});

	it("should not update the username if it's not changed", async () => {
		stubs.findOneUserById.returns({ username: 'oldUsername', name: 'oldName' });
		stubs.validateName.returns(true);
		stubs.setUsername.returns(true);
		await saveUserIdentity({ _id: 'valid_id', username: 'oldUsername', name: 'oldName' });

		expect(stubs.validateName.called).to.be.false;
		expect(stubs.setUsername.called).to.be.false;
		expect(stubs.updateUsernameOfEditByUserId.called).to.be.false;
		expect(stubs.updateAllUsernamesByUserId.called).to.be.false;
		expect(stubs.updateUsernameAndMessageOfMentionByIdAndOldUsername.called).to.be.false;
		expect(stubs.updateDirectNameAndFnameByName.called).to.be.false;
		expect(stubs.updateUserReferences.called).to.be.false;
		expect(stubs.updateHistoryReferences.called).to.be.false;
	});

	it('should update Subscriptions, VideoConference and Call History if name changes', async () => {
		stubs.findOneUserById.returns({ name: 'oldName', username: 'oldUsername' });
		stubs.setRealName.returns(true);
		const result = await saveUserIdentity({ _id: 'valid_id', name: 'name', username: 'oldUsername' });

		expect(stubs.setUsername.called).to.be.false;
		expect(stubs.setRealName.called).to.be.true;
		expect(stubs.updateUsernameOfEditByUserId.called).to.be.false;
		expect(stubs.updateDirectNameAndFnameByName.called).to.be.true;
		expect(stubs.updateUserReferences.called).to.be.true;
		expect(stubs.updateHistoryReferences.called).to.be.true;
		expect(result).to.be.true;
	});

	it('rewrites outgoing webhooks on the old @username within the rename, before the background reference updates', async () => {
		const session = { inTransaction: () => true, onceSuccesfulCommit: (cb: () => void) => cb() };
		stubs.findOneUserById.returns({ _id: 'valid_id', username: 'oldUsername' });
		stubs.validateName.returns(true);
		stubs.setUsername.returns(true);
		stubs.updateIntegrationsUsername.resolves({ matchedCount: 1, modifiedCount: 1 });
		const setImmediateStub = sinon.stub(global, 'setImmediate');

		try {
			const result = await saveUserIdentity({ _id: 'valid_id', username: 'newUsername', updateUsernameInBackground: true, session });

			expect(result).to.be.true;
			expect(stubs.updateIntegrationsUsername.calledOnceWith('oldUsername', 'newUsername', { session })).to.be.true;
			expect(stubs.notifyOnIntegrationChangedByChannels.calledOnceWith(['@newUsername'])).to.be.true;
			expect(setImmediateStub.calledOnce).to.be.true;
		} finally {
			setImmediateStub.restore();
		}
	});

	it('refreshes outgoing webhooks on the new @username even when the real name is rejected after the rename', async () => {
		stubs.findOneUserById.returns({ _id: 'valid_id', username: 'oldUsername', name: 'Old Name' });
		stubs.validateName.returns(true);
		stubs.setUsername.returns(true);
		stubs.setRealName.resolves(undefined);
		stubs.updateIntegrationsUsername.resolves({ matchedCount: 1, modifiedCount: 1 });

		const result = await saveUserIdentity({ _id: 'valid_id', username: 'newUsername', name: '' });

		expect(result).to.be.false;
		expect(stubs.notifyOnIntegrationChangedByChannels.calledOnceWith(['@newUsername'])).to.be.true;
	});

	it('preserves previous username when only name is updated', async () => {
		stubs.findOneUserById.returns({ _id: 'valid_id', name: 'Old Name', username: 'oldUsername' });
		stubs.setRealName.resolves(true);
		stubs.updateDirectNameAndFnameByName.resolves({ modifiedCount: 1 });

		const result = await saveUserIdentity({ _id: 'valid_id', name: 'New Name' });

		expect(result).to.be.true;
		expect(stubs.updateDirectNameAndFnameByName.calledOnceWithExactly('oldUsername', undefined, 'New Name')).to.be.true;
		expect(stubs.notifyOnSubscriptionChangedByNameAndRoomType.calledOnceWithExactly({ t: 'd', name: 'oldUsername' })).to.be.true;
		expect(stubs.updateUserReferences.calledOnceWithExactly('valid_id', 'oldUsername', 'New Name')).to.be.true;
		expect(stubs.updateHistoryReferences.calledOnceWithExactly('valid_id', 'oldUsername', 'New Name')).to.be.true;
	});

	it('preserves previous name when only username is updated', async () => {
		stubs.findOneUserById.returns({ _id: 'valid_id', name: 'Old Name', username: 'oldUsername' });
		stubs.validateName.returns(true);
		stubs.setUsername.resolves(true);
		stubs.updateIntegrationsUsername.resolves({ matchedCount: 0, modifiedCount: 0 });
		stubs.getStore.returns({ model: { findOneByName: sinon.stub().resolves(null), deleteFile: sinon.stub(), updateFileNameById: sinon.stub() } });
		stubs.findByMention.returns((async function* () {})());
		stubs.replaceUsername.resolves({ modifiedCount: 0 });
		stubs.replaceMutedUsername.resolves({ modifiedCount: 0 });
		stubs.replaceUsernameOfUserByUserId.resolves({ modifiedCount: 0 });
		stubs.setUserUsernameByUserId.resolves({ modifiedCount: 0 });
		stubs.replaceUsernameOfAgentByUserId.resolves({ modifiedCount: 0 });
		stubs.updateDirectNameAndFnameByName.resolves({ modifiedCount: 1 });

		const result = await saveUserIdentity({ _id: 'valid_id', username: 'newUsername' });

		expect(result).to.be.true;
		expect(stubs.updateDirectNameAndFnameByName.calledOnceWithExactly('oldUsername', 'newUsername', undefined)).to.be.true;
		expect(stubs.notifyOnSubscriptionChangedByNameAndRoomType.calledOnceWithExactly({ t: 'd', name: 'newUsername' })).to.be.true;
		expect(stubs.updateUserReferences.calledOnceWithExactly('valid_id', 'newUsername', 'Old Name')).to.be.true;
		expect(stubs.updateHistoryReferences.calledOnceWithExactly('valid_id', 'newUsername', 'Old Name')).to.be.true;
	});

	it('does not update references when both name and username are omitted', async () => {
		stubs.findOneUserById.returns({ _id: 'valid_id', name: 'Old Name', username: 'oldUsername' });

		const result = await saveUserIdentity({ _id: 'valid_id' });

		expect(result).to.be.true;
		expect(stubs.setRealName.called).to.be.false;
		expect(stubs.setUsername.called).to.be.false;
		expect(stubs.updateDirectNameAndFnameByName.called).to.be.false;
		expect(stubs.notifyOnSubscriptionChangedByNameAndRoomType.called).to.be.false;
		expect(stubs.updateUserReferences.called).to.be.false;
		expect(stubs.updateHistoryReferences.called).to.be.false;
	});
});
