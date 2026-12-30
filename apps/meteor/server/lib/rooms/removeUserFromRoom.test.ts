import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const messageMock = { saveSystemMessage: sinon.stub().resolves() };
const teamMock = { removeMember: sinon.stub().resolves() };
const subscriptionsMock = { findOneByRoomIdAndUserId: sinon.stub() };

let performUserRemoval: any;

describe('performUserRemoval', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { Apps: {}, AppEvents: {} } });
		mock.module('@rocket.chat/core-services', {
			exports: { Message: messageMock, Team: teamMock, Room: { removeSubscription: sinon.stub().resolves(null) }, ClientSafeError: Error },
		});
		mock.module('../../settings', { exports: { settings: { get: sinon.stub() } } });
		mock.module('../callbacks/afterLeaveRoomCallback', { exports: { afterLeaveRoomCallback: { run: sinon.stub() } } });
		mock.module('../callbacks/beforeLeaveRoomCallback', { exports: { beforeLeaveRoomCallback: { run: sinon.stub() } } });
		mock.module('../notifyListener', { exports: { notifyOnRoomChangedById: sinon.stub(), notifyOnSubscriptionChanged: sinon.stub() } });
		({ performUserRemoval } = await import('./removeUserFromRoom'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Subscriptions', subscriptionsMock);
		mockModel('Rooms', {});
	});

	beforeEach(() => {
		subscriptionsMock.findOneByRoomIdAndUserId.resolves({ _id: 'sub1' });
		teamMock.removeMember.resetHistory();
	});

	it('should save the user who removed the member as the message author', async () => {
		const byUser = { _id: 'admin1', username: 'admin' };

		await performUserRemoval({ _id: 'room1', t: 'c', teamMain: true }, { _id: 'user1', username: 'removed' }, { byUser });

		const { args } = messageMock.saveSystemMessage.firstCall;
		expect(args[0]).to.equal('removed-user-from-team');
		expect(args[2]).to.equal('removed');
		expect(args[3]).to.equal(byUser);
		expect(args[4]).to.be.undefined;
	});

	it('should clear the team membership when the user has no subscription to the team main room', async () => {
		subscriptionsMock.findOneByRoomIdAndUserId.resolves(null);

		await performUserRemoval({ _id: 'room1', t: 'p', teamMain: true, teamId: 'team1' }, { _id: 'user1', username: 'removed' });

		expect(teamMock.removeMember.calledOnceWithExactly('team1', 'user1')).to.be.true;
	});

	it('should keep the team membership when the user has no subscription to a team channel that is not the main room', async () => {
		subscriptionsMock.findOneByRoomIdAndUserId.resolves(null);

		await performUserRemoval({ _id: 'room2', t: 'c', teamId: 'team1' }, { _id: 'user1', username: 'removed' });

		expect(teamMock.removeMember.called).to.be.false;
	});
});
