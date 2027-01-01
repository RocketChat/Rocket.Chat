import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import sinon from 'sinon';

const addUserRolesAsync = sinon.stub();
const findOneByMainRoomId = sinon.stub();
const updateRolesByTeamIdAndUserId = sinon.stub();

let relinquishRoomOwnerships: typeof import('./relinquishRoomOwnerships').relinquishRoomOwnerships;

const createSubscribedRoom = (rid: string, newOwner: string | null) => ({
	rid,
	t: 'c',
	shouldBeRemoved: false,
	shouldChangeOwner: !!newOwner,
	userIsLastOwner: !!newOwner,
	newOwner,
});

describe('relinquishRoomOwnerships', () => {
	before(async () => {
		mock.module('../../api/lib/eraseTeam', {
			exports: { eraseRoomLooseValidation: sinon.stub(), eraseTeamOnRelinquishRoomOwnerships: sinon.stub() },
		});
		mock.module('../media/file-upload', { exports: { FileUpload: { removeFilesByRoomId: sinon.stub() } } });
		mock.module('../notifyListener', { exports: { notifyOnSubscriptionChanged: sinon.stub() } });
		mock.module('../roles/addUserRoles', { exports: { addUserRolesAsync } });
		mockModel('Messages', { removeByRoomIds: sinon.stub() });
		mockModel('ReadReceipts', { removeByRoomIds: sinon.stub() });
		mockModel('ReadReceiptsArchive', { removeByRoomIds: sinon.stub() });
		mockModel('Rooms', { findByIds: sinon.stub().returns({ toArray: async () => [] }) });
		mockModel('Subscriptions', { removeByRoomIds: sinon.stub() });
		mockModel('Team', { findOneByMainRoomId });
		mockModel('TeamMember', { updateRolesByTeamIdAndUserId });
		mockModel('Users', { removeRoomByRoomIds: sinon.stub() });

		({ relinquishRoomOwnerships } = await import('./relinquishRoomOwnerships'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		[addUserRolesAsync, findOneByMainRoomId, updateRolesByTeamIdAndUserId].forEach((stub) => stub.reset());
		findOneByMainRoomId.resolves(null);
		findOneByMainRoomId.withArgs('teamRoom').resolves({ _id: 'teamId' });
	});

	it('makes the new owner of the main room of a team an owner of the team', async () => {
		await relinquishRoomOwnerships('uid', [createSubscribedRoom('teamRoom', 'newOwner')], false);

		sinon.assert.calledOnceWithExactly(addUserRolesAsync, 'newOwner', ['owner'], 'teamRoom');
		sinon.assert.calledOnceWithExactly(updateRolesByTeamIdAndUserId, 'teamId', 'newOwner', ['owner']);
	});

	it('only changes the owner of a room that is not the main room of a team', async () => {
		await relinquishRoomOwnerships('uid', [createSubscribedRoom('channel', 'newOwner')], false);

		sinon.assert.calledOnceWithExactly(addUserRolesAsync, 'newOwner', ['owner'], 'channel');
		sinon.assert.notCalled(updateRolesByTeamIdAndUserId);
	});

	it('does not touch the team when its main room keeps another owner', async () => {
		await relinquishRoomOwnerships('uid', [createSubscribedRoom('teamRoom', null)], false);

		sinon.assert.notCalled(addUserRolesAsync);
		sinon.assert.notCalled(updateRolesByTeamIdAndUserId);
	});
});
