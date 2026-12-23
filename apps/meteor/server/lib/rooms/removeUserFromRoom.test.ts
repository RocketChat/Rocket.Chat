import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const messageMock = { saveSystemMessage: sinon.stub().resolves() };

const beforeLeave = sinon.stub();
const removeSubscription = sinon.stub().resolves(null);
const findRoom = sinon.stub();

let performUserRemoval: any;
let removeUserFromRoom: typeof import('./removeUserFromRoom').removeUserFromRoom;

describe('removing a user from a room', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { Apps: {}, AppEvents: {} } });
		mock.module('@rocket.chat/core-services', {
			exports: { Message: messageMock, Team: {}, Room: { beforeLeave, removeSubscription }, ClientSafeError: Error },
		});
		mock.module('../../settings', { exports: { settings: { get: sinon.stub() } } });
		mock.module('../callbacks/afterLeaveRoomCallback', { exports: { afterLeaveRoomCallback: { run: sinon.stub() } } });
		mock.module('../callbacks/beforeLeaveRoomCallback', { exports: { beforeLeaveRoomCallback: { run: sinon.stub() } } });
		mock.module('../notifyListener', { exports: { notifyOnRoomChangedById: sinon.stub(), notifyOnSubscriptionChanged: sinon.stub() } });
		({ performUserRemoval, removeUserFromRoom } = await import('./removeUserFromRoom'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Subscriptions', {
			findOneByRoomIdAndUserId: sinon.stub().resolves({ _id: 'sub1' }),
		});
		mockModel('Rooms', { findOneById: findRoom });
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

	describe('while federation is off and the room refuses to let anyone leave', () => {
		const user = createFakeUser({ username: 'removed' });
		const xmppRoom = createFakeRoom({
			t: 'c',
			xmppFederation: { version: 1, role: 'host-muc', muc: 'general@conference.rc.example', origin: 'rc.example' },
		});

		beforeEach(() => {
			removeSubscription.resetHistory();
			beforeLeave.rejects(new Error('refused'));
		});

		it('should remove a user who loses access to an XMPP room automatically (configuration-and-lifecycle R16)', async () => {
			findRoom.resolves(xmppRoom);

			await removeUserFromRoom(xmppRoom._id, user, { automatic: true });

			expect(removeSubscription.calledOnceWithExactly(xmppRoom._id, user._id)).to.equal(true);
		});

		it('should not remove a user from an XMPP room by hand (configuration-and-lifecycle R16)', async () => {
			findRoom.resolves(xmppRoom);

			await expect(removeUserFromRoom(xmppRoom._id, user)).to.be.rejectedWith('refused');

			expect(removeSubscription.called).to.equal(false);
		});

		it('should not remove a user from a Matrix room, even automatically', async () => {
			const matrixRoom = createFakeRoom({ t: 'c', federated: true });
			findRoom.resolves(matrixRoom);

			await expect(removeUserFromRoom(matrixRoom._id, user, { automatic: true })).to.be.rejectedWith('refused');

			expect(removeSubscription.called).to.equal(false);
		});
	});
});
