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
};

const Message = {
	saveSystemMessage: sinon.stub(),
};

const Room = { create: sinon.stub() };

const Team = { insertOne: sinon.stub(), updateMainRoomForTeam: sinon.stub() };

const TeamMember = { insertMany: sinon.stub() };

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

	describe('create', () => {
		beforeEach(() => {
			checkUsernameAvailability.reset();
			Rooms.findOneByName.reset();
			Rooms.findOneById.reset();
			Rooms.setTeamMainById.reset();
			Users.findOneById.reset();
			Users.findActiveByIdsOrUsernames.reset();
			Room.create.reset();
			Team.insertOne.reset();
			Team.updateMainRoomForTeam.reset();
			TeamMember.insertMany.reset();

			checkUsernameAvailability.resolves(true);
			Rooms.findOneByName.resolves(null);
			Users.findOneById.resolves({ _id: 'caller', username: 'caller' });
			Room.create.resolves({ _id: 'room-id' });
			Team.insertOne.resolves({ insertedId: 'team-id' });
			Users.findActiveByIdsOrUsernames.returns({ toArray: () => Promise.resolve([]) });
		});

		it('should reject missing, empty, or whitespace-only team.name', async () => {
			await expect(service.create('caller', { team: undefined as any })).to.be.rejectedWith('invalid-team-name');
			await expect(service.create('caller', { team: { name: '', type: 0 } })).to.be.rejectedWith('invalid-team-name');
			await expect(service.create('caller', { team: { name: '   ', type: 0 } })).to.be.rejectedWith('invalid-team-name');
			expect(checkUsernameAvailability.called).to.be.false;
		});

		it('should reject invalid team.type', async () => {
			await expect(service.create('caller', { team: { name: 'team', type: 99 as any } })).to.be.rejectedWith('invalid-team-type');
			await expect(service.create('caller', { team: { name: 'team', type: undefined as any } })).to.be.rejectedWith('invalid-team-type');
			expect(checkUsernameAvailability.called).to.be.false;
		});

		it('should reject non-array members', async () => {
			await expect(service.create('caller', { team: { name: 'team', type: 0 }, members: 'user-1' as any })).to.be.rejectedWith(
				'invalid-members',
			);
			await expect(service.create('caller', { team: { name: 'team', type: 0 }, members: 123 as any })).to.be.rejectedWith(
				'invalid-members',
			);
		});

		it('should filter out undefined and empty entries from members array', async () => {
			Users.findActiveByIdsOrUsernames.returns({
				toArray: () => Promise.resolve([{ _id: 'user-1', username: 'user1' }]),
			});

			await service.create('caller', {
				team: { name: 'team', type: 0 },
				members: [undefined, '', '   ', 'user-1'] as any,
			});

			expect(Users.findActiveByIdsOrUsernames.calledOnce).to.be.true;
			expect(Users.findActiveByIdsOrUsernames.firstCall.args[0]).to.deep.equal(['user-1']);
		});

		it('should reject a room.id that does not exist', async () => {
			Rooms.findOneById.resolves(null);

			await expect(
				service.create('caller', {
					team: { name: 'team', type: 0 },
					room: { id: 'missing-room', name: 'team' },
				}),
			).to.be.rejectedWith('invalid-room');
		});

		it('should reject an empty or whitespace-only owner when owner is provided', async () => {
			await expect(service.create('caller', { team: { name: 'team', type: 0 }, owner: '' })).to.be.rejectedWith('invalid-owner');
			await expect(service.create('caller', { team: { name: 'team', type: 0 }, owner: '   ' })).to.be.rejectedWith('invalid-owner');
		});
	});
});
