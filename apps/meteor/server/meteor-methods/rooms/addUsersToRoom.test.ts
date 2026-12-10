import { before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const broadcast = sandbox.stub();
const hasPermissionAsync = sandbox.stub();
const beforeAddUsersToRoom = { run: sandbox.stub() };
const translate = sandbox.stub();
const prepareRoomAddition = sandbox.stub();
const completeRoomAddition = sandbox.stub();

const Rooms = { findOneById: sandbox.stub() };
const Users = { findOneByUsernameIgnoringCase: sandbox.stub() };
const Subscriptions = { findOneByRoomIdAndUserId: sandbox.stub(), findByRoomIdAndUserIds: sandbox.stub() };

let addUsersToRoomMethod: any;

before(async () => {
	mock.module('@rocket.chat/core-services', { exports: { api: { broadcast }, ClientSafeError } });
	mock.module('../../lib/authorization/hasPermission', { exports: { hasPermissionAsync } });
	mock.module('../../lib/callbacks/beforeAddUserToRoom', { exports: { beforeAddUsersToRoom } });
	mock.module('../../lib/i18n', { exports: { i18n: { t: translate } } });
	mock.module('../../lib/rooms/addUserToRoom', { exports: { prepareRoomAddition, completeRoomAddition } });
	({ addUsersToRoomMethod } = await import('./addUsersToRoom'));
});

const room = { _id: 'rid1', t: 'c' };
const inviter = { _id: 'inviter', username: 'inviter' };
const users = {
	alice: { _id: 'alice-id', username: 'alice' },
	bob: { _id: 'bob-id', username: 'bob' },
	carol: { _id: 'carol-id', username: 'carol' },
};

const nextMacrotask = () => new Promise((resolve) => setImmediate(resolve));

const addUsers = (usernames: string[]) => addUsersToRoomMethod(inviter._id, { rid: room._id, users: usernames }, inviter);

const subscriptionsOf = (subscriptions: Array<{ u: { _id: string }; status?: string }>) => ({ toArray: async () => subscriptions });

describe('addUsersToRoomMethod', () => {
	let prepared: unknown[];

	const accept = async (rid: string, userToBeAdded: unknown, by: unknown) => {
		const addition = { room: { _id: rid }, userToBeAdded, inviter: by, now: new Date() };
		prepared.push(addition);
		return addition;
	};

	beforeEach(() => {
		sandbox.reset();
		mockModel('Rooms', Rooms);
		mockModel('Users', Users);
		mockModel('Subscriptions', Subscriptions);

		prepared = [];
		Rooms.findOneById.resolves(room);
		Subscriptions.findOneByRoomIdAndUserId.resolves({ _id: 'inviter-subscription' });
		hasPermissionAsync.resolves(true);
		Users.findOneByUsernameIgnoringCase.callsFake(async (username: keyof typeof users) => users[username] ?? null);
		Subscriptions.findByRoomIdAndUserIds.returns(subscriptionsOf([]));
		prepareRoomAddition.callsFake(accept);
		completeRoomAddition.resolves(true);
		translate.callsFake((key: string, { username }: { username: string }) => `${key}:${username}`);
	});

	it('should add no one when the room refuses one of the listed users', async () => {
		const refusal = new ClientSafeError('error-app-prevented', 'Prevented by an app');
		prepareRoomAddition.callsFake(async (rid: string, userToBeAdded: { username: string }, by: unknown) => {
			if (userToBeAdded.username !== users.bob.username) {
				return accept(rid, userToBeAdded, by);
			}
			// Refuse only after everyone else passed, so adding users as they pass would already have added them
			await nextMacrotask();
			throw refusal;
		});

		const error = await addUsers([users.alice.username, users.bob.username, users.carol.username]).catch((e: unknown) => e);
		await nextMacrotask();

		expect(error).to.equal(refusal);
		expect(prepared.map(({ userToBeAdded }: any) => userToBeAdded)).to.deep.equal([users.alice, users.carol]);
		expect(completeRoomAddition.called).to.be.false;
	});

	it('should add every listed user once all of them pass the checks', async () => {
		const result = await addUsers([users.alice.username, users.bob.username]);

		expect(result).to.be.true;
		expect(prepareRoomAddition.getCalls().map((call) => call.args)).to.deep.equal([
			[room._id, users.alice, inviter],
			[room._id, users.bob, inviter],
		]);
		expect(completeRoomAddition.getCalls().map((call) => call.args[0])).to.deep.equal(prepared);
	});

	it('should not add a user the checks leave out on purpose', async () => {
		prepareRoomAddition.withArgs(room._id, users.bob).resolves(undefined);

		await addUsers([users.alice.username, users.bob.username]);

		expect(prepared).to.have.lengthOf(1);
		expect(completeRoomAddition.getCalls().map((call) => call.args[0])).to.deep.equal(prepared);
	});

	it('should neither check nor add a user already in the room, and tell the inviter they are there', async () => {
		Subscriptions.findByRoomIdAndUserIds.returns(subscriptionsOf([{ u: { _id: users.alice._id } }]));

		await addUsers([users.alice.username, users.bob.username]);

		expect(prepareRoomAddition.getCalls().map((call) => call.args[1])).to.deep.equal([users.bob]);
		expect(completeRoomAddition.getCalls().map((call) => call.args[0])).to.deep.equal(prepared);
		expect(broadcast.getCalls().map((call) => call.args)).to.deep.equal([
			['notify.ephemeralMessage', inviter._id, room._id, { msg: `Username_is_already_in_here:${users.alice.username}` }],
		]);
	});

	it('should check and add a user listed twice only once', async () => {
		await addUsers([users.alice.username, users.alice.username]);

		expect(prepareRoomAddition.getCalls().map((call) => call.args[1])).to.deep.equal([users.alice]);
		expect(completeRoomAddition.calledOnce).to.be.true;
	});

	it('should add no one when one of the listed users is banned from the room', async () => {
		Subscriptions.findByRoomIdAndUserIds.returns(subscriptionsOf([{ u: { _id: users.bob._id }, status: 'BANNED' }]));

		const error = await addUsers([users.alice.username, users.bob.username]).catch((e: unknown) => e);

		expect(error).to.include({ error: 'error-user-is-banned' });
		expect(prepareRoomAddition.called).to.be.false;
		expect(completeRoomAddition.called).to.be.false;
	});

	it('should add no one when one of the listed users does not exist', async () => {
		const error = await addUsers([users.alice.username, 'nobody']).catch((e: unknown) => e);

		expect(error).to.include({ error: 'error-user-not-found' });
		expect(prepareRoomAddition.called).to.be.false;
		expect(completeRoomAddition.called).to.be.false;
	});
});
