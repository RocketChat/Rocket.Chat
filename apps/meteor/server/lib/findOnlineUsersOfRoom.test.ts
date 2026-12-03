import { before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const getUsersHiddenFrom = sinon.stub();
const findNotOfflineByRoomId = sinon.stub();

let findOnlineUsersOfRoom: typeof import('./findOnlineUsersOfRoom').findOnlineUsersOfRoom;

before(async () => {
	mock.module('./statusVisibility/hiddenUsers', { exports: { getUsersHiddenFrom } });
	({ findOnlineUsersOfRoom } = await import('./findOnlineUsersOfRoom'));
});

describe('findOnlineUsersOfRoom', () => {
	before(() => {
		mockModel('Users', { findNotOfflineByRoomId });
	});

	beforeEach(() => {
		getUsersHiddenFrom.reset();
		findNotOfflineByRoomId.reset();

		getUsersHiddenFrom.resolves({ hideAll: false });
		findNotOfflineByRoomId.returns({ toArray: sinon.stub().resolves([{ _id: 'u1', username: 'alice' }]) });
	});

	it("returns the room's online members with only their usernames", async () => {
		const online = await findOnlineUsersOfRoom('room', 'viewer');

		expect(online).to.deep.equal([{ _id: 'u1', username: 'alice' }]);
		expect(getUsersHiddenFrom.calledOnceWithExactly('viewer')).to.be.true;
		expect(findNotOfflineByRoomId.calledOnce).to.be.true;
		expect(findNotOfflineByRoomId.firstCall.args[0]).to.equal('room');
		expect(findNotOfflineByRoomId.firstCall.args[2]).to.deep.equal({ projection: { username: 1 } });
	});

	it('excludes nobody when no one is hidden from the viewer', async () => {
		await findOnlineUsersOfRoom('room', 'viewer');

		expect(findNotOfflineByRoomId.firstCall.args[1]).to.deep.equal({});
	});

	it('excludes the users hidden from the viewer', async () => {
		getUsersHiddenFrom.resolves({ hideAll: false, hidden: ['u2', 'u3'] });

		await findOnlineUsersOfRoom('room', 'viewer');

		expect(findNotOfflineByRoomId.firstCall.args[1]).to.deep.equal({ _id: { $nin: ['u2', 'u3'] } });
	});

	it('matches no one when everyone is hidden from the viewer', async () => {
		getUsersHiddenFrom.resolves({ hideAll: true });

		await findOnlineUsersOfRoom('room', 'viewer');

		expect(findNotOfflineByRoomId.firstCall.args[1]).to.deep.equal({ $nor: [{}] });
	});
});
