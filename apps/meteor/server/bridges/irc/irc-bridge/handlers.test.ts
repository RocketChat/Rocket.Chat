import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import handleOnLeaveRoom from './localHandlers/onLeaveRoom';
import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../../tests/mocks/data';

const findUser = sinon.stub();
const createUser = sinon.stub();
const loginIrcUser = sinon.stub();
const findSubscriptions = sinon.stub();
const notifyById = sinon.stub();
const updateUser = sinon.stub();
const findRooms = sinon.stub();

describe('IRC bridge handlers', () => {
	before(() => {
		mock.module('../../../lib/logger/system', { exports: { SystemLogger: { error: sinon.stub() } } });
		mock.module('../../../lib/notifyListener', { exports: { notifyOnUserChange: sinon.stub(), notifyOnUserChangeById: notifyById } });
		mock.module('@rocket.chat/core-services', { exports: { Room: { getUserRoomIds: async () => ['channel', 'dm'] } } });
		mockModel('Users', { findOneById: findUser, create: createUser, setLocalIrcProfile: updateUser, loginIrcUser });
		mockModel('Rooms', { findByIds: findRooms });
		mockModel('Subscriptions', { findByRoomId: findSubscriptions });
	});

	after(() => mock.restoreAll());

	beforeEach(() => sinon.reset());

	it('rejoins channels on login and only sends direct room joins for newly created users', async () => {
		const { registerLocalUser } = await import('./registerLocalUser');
		const user = createFakeUser({ username: 'alice' });
		const channel = createFakeRoom({ t: 'c' });
		const dm = createFakeRoom({ t: 'd' });
		updateUser.resolves(user);
		findRooms.returns([channel, dm]);

		for (const [event, joined] of [
			['handleOnLogin', [channel]],
			['handleOnCreateUser', [channel, dm]],
		] as const) {
			const sendCommand = sinon.spy();
			await registerLocalUser({ loggedInUsers: [], sendCommand, log: sinon.spy() }, user, event);
			expect(sendCommand.args).to.deep.equal([['registerUser', user], ...joined.map((room) => ['joinedChannel', { room, user }])]);
		}
	});

	it('forwards the departing user from the leave-room callback', () => {
		const user = createFakeUser();
		const room = createFakeRoom();
		const sendCommand = sinon.spy();
		handleOnLeaveRoom.call({ sendCommand }, { user }, room);
		expect(sendCommand.calledOnceWithExactly('leftChannel', { user, room })).to.be.true;
	});

	it('addresses an outgoing direct message to the other subscriber’s IRC nick', async () => {
		const sender = createFakeUser({ _id: 'sender', username: 'alice' });
		const message = createFakeMessage({ u: { _id: sender._id, username: 'alice' }, msg: 'hello' });
		const room = createFakeRoom({ t: 'd' });
		findSubscriptions.returns([{ u: message.u }, { u: { _id: 'recipient', username: 'bob' } }]);
		findUser.withArgs('recipient').resolves({ username: 'bob', profile: { irc: { nick: 'bob-irc' } } });
		findUser.withArgs(sender._id).resolves(sender);
		const sendCommand = sinon.spy();
		const { default: handleOnSaveMessage } = await import('./localHandlers/onSaveMessage');
		await handleOnSaveMessage.call({ sendCommand }, message, room);
		sinon.assert.calledOnceWithExactly(findSubscriptions, room._id, { projection: { 'u._id': 1, 'u.username': 1 } });
		expect(sendCommand.calledOnceWithExactly('sentMessage', { to: 'bob-irc', user: sender, message: 'hello' })).to.be.true;
	});

	it('stores the IRC host and notifies listeners with the inserted Rocket.Chat user ID', async () => {
		loginIrcUser.resolves(null);
		createUser.resolves({ insertedId: 'new-user' });
		const { default: handleUserRegistered } = await import('./peerHandlers/userRegistered');
		await handleUserRegistered.call({ log: sinon.spy() }, { nick: 'Bob', username: 'bob', host: 'irc.example.org' });
		expect(createUser.firstCall.args[0].profile.irc.hostname).to.equal('irc.example.org');
		expect(notifyById.calledOnceWithExactly({ id: 'new-user', clientAction: 'inserted' })).to.be.true;
	});
});
