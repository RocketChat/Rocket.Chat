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
	countGroupedByTeamId: sinon.stub(),
};

const Users = {
	findOneById: sinon.stub(),
	findActiveByIdsOrUsernames: sinon.stub(),
	findActiveByIds: sinon.stub(),
};

const Message = {
	saveSystemMessage: sinon.stub(),
};

const Room = { create: sinon.stub() };

const Team = {
	insertOne: sinon.stub(),
	updateMainRoomForTeam: sinon.stub(),
	findPaginated: sinon.stub(),
	findByIdsPaginated: sinon.stub(),
};

const TeamMember = { insertMany: sinon.stub(), findByUserId: sinon.stub(), countGroupedByTeamId: sinon.stub() };

const checkUsernameAvailability = sinon.stub();

const addUserToRoom = sinon.stub();

const filterDefaultChannelsForUser = sinon.stub();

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

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Team', Team);
		mockModel('Rooms', Rooms);
		mockModel('Users', Users);
		mockModel('TeamMember', TeamMember);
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
});

describe('Team service listings', () => {
	const page = <T>(records: T[]) => ({ cursor: { toArray: sinon.stub().resolves(records) }, totalCount: Promise.resolve(records.length) });
	const teams = [{ _id: 't1' }, { _id: 't2' }, { _id: 't3' }];

	before(() => {
		mockModel('Team', Team);
		mockModel('Rooms', Rooms);
		mockModel('TeamMember', TeamMember);
	});

	beforeEach(() => {
		Team.findPaginated.reset();
		Team.findByIdsPaginated.reset();
		TeamMember.findByUserId.reset();
		Rooms.countGroupedByTeamId.reset();
		TeamMember.countGroupedByTeamId.reset();

		Rooms.countGroupedByTeamId.resolves([
			{ _id: 't2', count: 4 },
			{ _id: 't1', count: 1 },
		]);
		TeamMember.countGroupedByTeamId.resolves([
			{ _id: 't1', count: 3 },
			{ _id: 't3', count: 7 },
		]);
	});

	it('should give every listed team its own room and member counts, from one grouped query per collection', async () => {
		Team.findPaginated.returns(page(teams));

		const { total, records } = await service.listAll({ offset: 0, count: 50 });

		expect(total).to.equal(3);
		expect(records.map(({ _id, rooms, numberOfUsers }: any) => ({ _id, rooms, numberOfUsers }))).to.deep.equal([
			{ _id: 't1', rooms: 1, numberOfUsers: 3 },
			{ _id: 't2', rooms: 4, numberOfUsers: 0 },
			{ _id: 't3', rooms: 0, numberOfUsers: 7 },
		]);
		expect(Rooms.countGroupedByTeamId.calledOnceWithExactly(['t1', 't2', 't3'])).to.be.true;
		expect(TeamMember.countGroupedByTeamId.calledOnceWithExactly(['t1', 't2', 't3'])).to.be.true;
	});

	it("should count only the teams on the requested page of the user's teams", async () => {
		TeamMember.findByUserId.returns({ toArray: sinon.stub().resolves([{ teamId: 't1' }, { teamId: 't3' }, { teamId: 't9' }]) });
		Team.findByIdsPaginated.returns(page([teams[0], teams[2]]));

		const { records } = await service.list('user-id', { offset: 0, count: 2 });

		expect(Team.findByIdsPaginated.firstCall.args[0]).to.deep.equal(['t1', 't3', 't9']);
		expect(Rooms.countGroupedByTeamId.calledOnceWithExactly(['t1', 't3'])).to.be.true;
		expect(records.map(({ _id, rooms, numberOfUsers }: any) => ({ _id, rooms, numberOfUsers }))).to.deep.equal([
			{ _id: 't1', rooms: 1, numberOfUsers: 3 },
			{ _id: 't3', rooms: 0, numberOfUsers: 7 },
		]);
	});

	it('should not run the count queries for an empty page', async () => {
		Team.findPaginated.returns(page([]));

		const { records } = await service.listAll({ offset: 100, count: 50 });

		expect(records).to.deep.equal([]);
		expect(Rooms.countGroupedByTeamId.called).to.be.false;
		expect(TeamMember.countGroupedByTeamId.called).to.be.false;
	});
});
