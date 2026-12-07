import { before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import handleOnLeaveRoom from './localHandlers/onLeaveRoom';
import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../../tests/mocks/data';

const findUser = sinon.stub();
const createUser = sinon.stub();
const findSubscriptions = sinon.stub();
const notifyById = sinon.stub();
let handleOnSaveMessage: typeof import('./localHandlers/onSaveMessage').default;
let handleUserRegistered: typeof import('./peerHandlers/userRegistered').default;

before(async () => {
	mock.module('@rocket.chat/models', {
		exports: { Users: { findOne: findUser, create: createUser }, Subscriptions: { findByRoomId: findSubscriptions } },
	});
	mock.module('../../../lib/logger/system', { exports: { SystemLogger: { error: sinon.stub() } } });
	mock.module('../../../lib/notifyListener', { exports: { notifyOnUserChange: sinon.stub(), notifyOnUserChangeById: notifyById } });
	({ default: handleOnSaveMessage } = await import('./localHandlers/onSaveMessage'));
	({ default: handleUserRegistered } = await import('./peerHandlers/userRegistered'));
});

describe('IRC bridge handlers', () => {
	beforeEach(() => {
		sinon.reset();
	});

	it('forwards the departing user from the leave-room callback', async () => {
		const user = createFakeUser();
		const room = createFakeRoom();
		const sendCommand = sinon.spy();
		await handleOnLeaveRoom.call({ sendCommand }, { user }, room);
		expect(sendCommand.calledOnceWithExactly('leftChannel', { user, room })).to.be.true;
	});

	it('addresses an outgoing direct message to the other subscriber’s IRC nick', async () => {
		const sender = createFakeUser({ _id: 'sender', username: 'alice' });
		const message = createFakeMessage({ u: { _id: sender._id, username: 'alice' }, msg: 'hello' });
		const room = createFakeRoom({ t: 'd' });
		findSubscriptions.returns([{ u: message.u }, { u: { _id: 'recipient', username: 'bob' } }]);
		findUser.withArgs({ username: 'bob' }).resolves({ username: 'bob', profile: { irc: { nick: 'bob-irc' } } });
		findUser.withArgs({ _id: sender._id }).resolves(sender);
		const sendCommand = sinon.spy();
		await handleOnSaveMessage.call({ sendCommand }, message, room);
		expect(sendCommand.calledOnceWithExactly('sentMessage', { to: 'bob-irc', user: sender, message: 'hello' })).to.be.true;
	});

	it('stores the IRC host and notifies listeners with the inserted Rocket.Chat user ID', async () => {
		findUser.resolves(null);
		createUser.resolves({ insertedId: 'new-user' });
		await handleUserRegistered.call({ log: sinon.spy() }, { nick: 'Bob', username: 'bob', host: 'irc.example.org' });
		expect(createUser.firstCall.args[0].profile.irc.hostname).to.equal('irc.example.org');
		expect(notifyById.calledOnceWithExactly({ id: 'new-user', clientAction: 'inserted' })).to.be.true;
	});
});
