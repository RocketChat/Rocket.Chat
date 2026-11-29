import { before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const Rooms = {
	findOneByName: sinon.stub(),
	setTeamMainById: sinon.stub(),
	findDefaultRoomsForTeam: sinon.stub(),
	findOneById: sinon.stub(),
	unsetTeamId: sinon.stub(),
	findPaginatedByTeamIdContainingNameAndDefault: sinon.stub(),
	findByTeamId: sinon.stub(),
	findPaginatedByIds: sinon.stub(),
};

const Users = {
	findOneById: sinon.stub(),
	findActiveByIdsOrUsernames: sinon.stub(),
	findActiveByIds: sinon.stub(),
	findActive: sinon.stub(),
};

const Subscriptions = { findByUserIdAndRoomIds: sinon.stub() };

const Message = {
	saveSystemMessage: sinon.stub(),
};

const Room = { create: sinon.stub() };

const Team = { insertOne: sinon.stub(), updateMainRoomForTeam: sinon.stub(), findOneById: sinon.stub() };

const TeamMember = { insertMany: sinon.stub(), findOneByUserIdAndTeamId: sinon.stub(), findPaginatedMembersInfoByTeamId: sinon.stub() };

const getSubscribedRoomsForUserWithDetails = sinon.stub();

const checkUsernameAvailability = sinon.stub();

const addUserToRoom = sinon.stub();

const filterDefaultChannelsForUser = sinon.stub();

let service: any;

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
			getSubscribedRoomsForUserWithDetails,
		},
	});
	mock.module('../../lib/rooms/removeUserFromRoom', {
		exports: {
			removeUserFromRoom: sinon.stub(),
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

describe('Team service', () => {
	before(() => {
		mockModel('Team', Team);
		mockModel('Rooms', Rooms);
		mockModel('Users', Users);
		mockModel('TeamMember', TeamMember);
		mockModel('Subscriptions', Subscriptions);
	});

	beforeEach(() => {
		addUserToRoom.reset();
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
	describe('sort', () => {
		const paginated = (records: unknown[]) => ({
			cursor: { toArray: sinon.stub().resolves(records) },
			totalCount: Promise.resolve(records.length),
		});

		beforeEach(() => {
			Team.findOneById.reset();
			Team.findOneById.resolves({ _id: 'team-id', type: 0, roomId: 'team-room' });
			TeamMember.findOneByUserIdAndTeamId.reset();
			TeamMember.findOneByUserIdAndTeamId.resolves({ _id: 'membership' });
		});

		it('should pass the sort and the page to the team rooms query', async () => {
			Rooms.findPaginatedByTeamIdContainingNameAndDefault.reset();
			Rooms.findPaginatedByTeamIdContainingNameAndDefault.returns(paginated([]));

			await service.listRooms(
				'caller',
				'team-id',
				{ getAllRooms: true, allowPrivateTeam: false },
				{ offset: 5, count: 10 },
				{ sort: { name: 1 } },
			);

			expect(Rooms.findPaginatedByTeamIdContainingNameAndDefault.firstCall.args[4]).to.deep.equal({
				skip: 5,
				limit: 10,
				sort: { name: 1 },
			});
		});

		it('should leave the team rooms unsorted when no sort is sent', async () => {
			Rooms.findPaginatedByTeamIdContainingNameAndDefault.reset();
			Rooms.findPaginatedByTeamIdContainingNameAndDefault.returns(paginated([]));

			await service.listRooms('caller', 'team-id', { getAllRooms: true, allowPrivateTeam: false }, { offset: 0, count: 10 });

			expect(Rooms.findPaginatedByTeamIdContainingNameAndDefault.firstCall.args[4]).to.deep.equal({ skip: 0, limit: 10 });
		});

		it('should pass the sort and the page to the rooms of user query', async () => {
			Rooms.findByTeamId.returns({ toArray: sinon.stub().resolves([{ _id: 'room-1', t: 'c' }]) });
			Subscriptions.findByUserIdAndRoomIds.returns({ toArray: sinon.stub().resolves([{ rid: 'room-1' }]) });
			Rooms.findPaginatedByIds.reset();
			Rooms.findPaginatedByIds.returns(paginated([{ _id: 'room-1' }]));
			getSubscribedRoomsForUserWithDetails.resolves([{ rid: 'room-1', userIsLastOwner: false }]);

			const result = await service.listRoomsOfUser(
				'caller',
				'team-id',
				'caller',
				false,
				false,
				{ offset: 5, count: 10 },
				{ sort: { name: -1 } },
			);

			expect(Rooms.findPaginatedByIds.firstCall.args).to.deep.equal([['room-1'], { skip: 5, limit: 10, sort: { name: -1 } }]);
			expect(result.records).to.have.lengthOf(1);
		});

		it('should pass the sort to the team members query', async () => {
			Users.findActive.returns({ toArray: sinon.stub().resolves([]) });
			TeamMember.findPaginatedMembersInfoByTeamId.reset();
			TeamMember.findPaginatedMembersInfoByTeamId.returns({ cursor: [], totalCount: Promise.resolve(0) });

			await service.members('caller', 'team-id', false, { offset: 5, count: 10 }, {}, { sort: { createdAt: 1 } });

			expect(TeamMember.findPaginatedMembersInfoByTeamId.firstCall.args).to.deep.equal([
				'team-id',
				10,
				5,
				{ userId: { $in: [] } },
				{ sort: { createdAt: 1 } },
			]);
		});
	});
});
