import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const Rooms = {
	findOneByName: sinon.stub(),
	setTeamMainById: sinon.stub(),
	findDefaultRoomsForTeam: sinon.stub(),
	findOneById: sinon.stub(),
	unsetTeamId: sinon.stub(),
};

const Users = {
	findOneById: sinon.stub(),
	findActiveByIdsOrUsernames: sinon.stub(),
	findActiveByIds: sinon.stub(),
	findByIds: sinon.stub(),
};

const Subscriptions = { findOneByRoomIdAndUserId: sinon.stub() };

const Message = {
	saveSystemMessage: sinon.stub(),
};

const Room = { create: sinon.stub() };

const Team = { insertOne: sinon.stub(), updateMainRoomForTeam: sinon.stub(), findOneById: sinon.stub() };

const TeamMember = { insertMany: sinon.stub(), findOneByUserIdAndTeamId: sinon.stub(), removeById: sinon.stub() };

const checkUsernameAvailability = sinon.stub();

const addUserToRoom = sinon.stub();

const filterDefaultChannelsForUser = sinon.stub();

const removeUserFromRoom = sinon.stub();

let service: any;

describe('Team service', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				Room,
				Authorization: {},
				Message,
				ServiceClassInternal: class {},
				api: {},
			},
		});
		mock.module('@rocket.chat/tools', {
			exports: {
				escapeRegExp: (value: string) => value,
			},
		});
		mock.module('../../lib/rooms/settings', {
			exports: {
				saveRoomName: sinon.stub(),
			},
		});
		mock.module('../../lib/rooms/settings/saveRoomType', {
			exports: {
				saveRoomType: sinon.stub(),
			},
		});
		mock.module('../../lib/rooms/addUserToRoom', {
			exports: {
				addUserToRoom,
			},
		});
		mock.module('../../lib/rooms/filterDefaultChannelsForUser', {
			exports: {
				filterDefaultChannelsForUser,
			},
		});
		mock.module('../../lib/users/checkUsernameAvailability', {
			exports: {
				checkUsernameAvailability,
			},
		});
		mock.module('../../lib/rooms/getRoomsWithSingleOwner', {
			exports: {
				getSubscribedRoomsForUserWithDetails: sinon.stub(),
			},
		});
		mock.module('../../lib/rooms/removeUserFromRoom', {
			exports: {
				removeUserFromRoom,
			},
		});
		mock.module('../../lib/notifyListener', {
			exports: {
				notifyOnSubscriptionChangedByRoomIdAndUserId: sinon.stub(),
				notifyOnRoomChangedById: sinon.stub(),
			},
		});
		mock.module('../../settings', {
			exports: {
				settings: { get: sinon.stub() },
			},
		});
		const { TeamService } = await import('./service');

		service = new TeamService();
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Team', Team);
		mockModel('Rooms', Rooms);
		mockModel('Users', Users);
		mockModel('TeamMember', TeamMember);
		mockModel('Subscriptions', Subscriptions);
	});

	beforeEach(() => {
		addUserToRoom.reset();
		removeUserFromRoom.reset();
		TeamMember.removeById.reset();
		Rooms.findDefaultRoomsForTeam.reset();
		Rooms.findOneById.reset();
		Rooms.unsetTeamId.reset();
		Users.findActiveByIds.reset();
		Message.saveSystemMessage.reset();
		filterDefaultChannelsForUser.reset();
		filterDefaultChannelsForUser.callsFake((rooms: unknown[]) => Promise.resolve(rooms));
	});

	it('should not forward client room options to room creation', async () => {
		checkUsernameAvailability.resolves(true);
		Rooms.findOneByName.resolves(null);
		Users.findOneById.resolves({ _id: 'caller', username: 'caller' });
		Room.create.resolves({ _id: 'room-id' });
		Team.insertOne.resolves({ insertedId: 'team-id' });

		await service.create('caller', {
			team: { name: 'team', type: 0 },
			room: { name: 'team', options: { app: { _id: 'spoofed', name: 'Spoofed' } } } as any,
		});

		expect(Room.create.calledOnce).to.equal(true);
		expect(Room.create.firstCall.args[1]).to.not.have.property('options');
	});

	it('should wait for default room membership operations to finish', { timeout: 15000 }, async () => {
		addUserToRoom.onFirstCall().resolves(true);
		addUserToRoom.onSecondCall().returns(
			new Promise<void>((resolve) => {
				setTimeout(() => {
					resolve();
				}, 20);
			}),
		);

		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () => Promise.resolve([{ _id: 'default-room' }]),
		});
		Users.findActiveByIds.returns({
			toArray: () =>
				Promise.resolve([
					{ _id: 'user-1', username: 'user-1' },
					{ _id: 'user-2', username: 'user-2' },
				]),
		});

		await service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [
			{ userId: 'user-1' },
			{ userId: 'user-2' },
		]);

		expect(addUserToRoom.callCount).to.equal(2);
	});

	it('should propagate errors from default room membership operations', { timeout: 15000 }, async () => {
		addUserToRoom.rejects(new Error('room-add-failed'));
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () => Promise.resolve([{ _id: 'default-room' }]),
		});
		Users.findActiveByIds.returns({
			toArray: () => Promise.resolve([{ _id: 'user-1', username: 'user-1' }]),
		});

		await expect(
			service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [{ userId: 'user-1' }]),
		).to.be.rejectedWith('room-add-failed');

		expect(addUserToRoom.callCount).to.equal(1);
	});

	it('should leave out the default rooms the user is not allowed to join', async () => {
		const allowedRoom = { _id: 'allowed-room' };
		const refusedRoom = { _id: 'refused-room' };

		addUserToRoom.resolves(true);
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () => Promise.resolve([allowedRoom, refusedRoom]),
		});
		Users.findActiveByIds.returns({
			toArray: () => Promise.resolve([{ _id: 'user-1', username: 'user-1' }]),
		});
		filterDefaultChannelsForUser.resolves([allowedRoom]);

		await service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [{ userId: 'user-1' }]);

		expect(addUserToRoom.callCount).to.equal(1);
		expect(addUserToRoom.firstCall.args[0]).to.equal('allowed-room');
	});

	it('should filter the default rooms without refreshing the member attributes or auditing the grant', async () => {
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () => Promise.resolve([{ _id: 'default-room' }]),
		});
		Users.findActiveByIds.returns({
			toArray: () => Promise.resolve([{ _id: 'user-1', username: 'user-1' }]),
		});

		await service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [{ userId: 'user-1' }]);

		expect(filterDefaultChannelsForUser.calledOnce).to.be.true;
		expect(filterDefaultChannelsForUser.firstCall.args[2]?.refreshUserAttributes).to.not.be.true;
		expect(filterDefaultChannelsForUser.firstCall.args[2]?.audit).to.equal(false);
	});

	it('should mark the removal from teams that LDAP sync makes as automatic (configuration-and-lifecycle R16)', async () => {
		const user = { _id: 'user', username: 'user' };
		Team.findOneById.resolves({ _id: 'team', roomId: 'team-room' });
		Users.findOneById.resolves(user);

		await service.removeMemberFromTeams('user', ['team']);

		expect(removeUserFromRoom.calledOnceWithExactly('team-room', user, { automatic: true })).to.equal(true);
	});

	describe('removeMembers', () => {
		const user = { _id: 'user', username: 'user' };
		const admin = { _id: 'admin', username: 'admin' };

		beforeEach(() => {
			Team.findOneById.resolves({ _id: 'team', roomId: 'team-room' });
			Users.findByIds.returns({ toArray: () => Promise.resolve([user]) });
			Users.findOneById.resolves(admin);
			TeamMember.findOneByUserIdAndTeamId.resolves({ _id: 'membership', userId: 'user' });
			Subscriptions.findOneByRoomIdAndUserId.resolves({ _id: 'subscription' });
		});

		it('should keep the user in the team when the room refuses the removal (configuration-and-lifecycle R16)', async () => {
			removeUserFromRoom.rejects(new Error('error-xmpp-federation-disabled'));

			await expect(service.removeMembers('admin', 'team', [{ userId: 'user' }])).to.be.rejectedWith('error-xmpp-federation-disabled');

			expect(TeamMember.removeById.called).to.equal(false);
		});

		it('should remove the user from the room and the team', async () => {
			await service.removeMembers('admin', 'team', [{ userId: 'user' }]);

			expect(removeUserFromRoom.calledOnceWithExactly('team-room', user, { byUser: admin })).to.equal(true);
			expect(TeamMember.removeById.calledOnceWithExactly('membership')).to.equal(true);
		});
	});

	describe('unsetTeamIdOfRooms', () => {
		const user = { _id: 'user-1', username: 'user-1', name: 'User One' };
		const team = { _id: 'team-id', roomId: 'team-room' };

		it('should announce the conversion on the main room and move the remaining rooms back to the workspace', async () => {
			Rooms.findOneById.resolves({ _id: 'team-room', name: 'team-room-name' });

			await service.unsetTeamIdOfRooms(user, team);

			expect(Message.saveSystemMessage.calledOnceWith('user-converted-to-channel', 'team-room', 'team-room-name', user)).to.be.true;
			expect(Rooms.unsetTeamId.calledOnceWith('team-id')).to.be.true;
		});

		it('should move the remaining rooms back to the workspace when the main room no longer exists', async () => {
			Rooms.findOneById.resolves(null);

			await service.unsetTeamIdOfRooms(user, team);

			expect(Message.saveSystemMessage.called).to.be.false;
			expect(Rooms.unsetTeamId.calledOnceWith('team-id')).to.be.true;
		});
	});
});
