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
	setTeamDefaultById: sinon.stub(),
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

const Team = { insertOne: sinon.stub(), updateMainRoomForTeam: sinon.stub(), findOneById: sinon.stub() };

const TeamMember = { insertMany: sinon.stub() };

const checkUsernameAvailability = sinon.stub();

const addUserToRoom = sinon.stub();

const filterDefaultChannelsForUser = sinon.stub();

const logError = sinon.stub();

const broadcast = sinon.stub();

const translate = sinon.stub();

const translationExists = sinon.stub();

const canAccessRoom = sinon.stub();

let service: any;

describe('Team service', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				Room,
				Authorization: { canAccessRoom },
				Message,
				ServiceClassInternal: class {},
				api: { broadcast },
				isClientSafeError: (error: any) => error?.errorType === 'Meteor.Error',
			},
		});
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					error = logError;
				},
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
		mock.module('../../lib/i18n', {
			exports: {
				i18n: { t: translate, exists: translationExists },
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
		addUserToRoom.resolves(true);
		Rooms.findDefaultRoomsForTeam.reset();
		Rooms.findOneById.reset();
		Rooms.unsetTeamId.reset();
		Users.findActiveByIds.reset();
		Message.saveSystemMessage.reset();
		filterDefaultChannelsForUser.reset();
		logError.reset();
		broadcast.reset();
		translate.reset();
		translate.callsFake((key: string, options: any) =>
			key === 'User_not_added_to_team_default_rooms_reason' ? `${options.rooms.join(' and ')}: ${options.reason}` : key,
		);
		translationExists.reset();
		translationExists.returns(false);
		Team.findOneById.reset();
		Users.findOneById.reset();
		canAccessRoom.reset();
		canAccessRoom.resolves(true);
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

	it('should keep adding the remaining rooms and members when one default room fails', async () => {
		const error = new Error('room-add-failed');
		addUserToRoom.withArgs('room-a', sinon.match({ _id: 'user-1' })).rejects(error);
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () =>
				Promise.resolve([
					{ _id: 'room-a', name: 'room-a' },
					{ _id: 'room-b', name: 'room-b' },
				]),
		});
		Team.findOneById.resolves({ roomId: 'team-main-room' });
		Users.findOneById.resolves({ _id: 'inviter', language: 'pt-BR' });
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

		expect(addUserToRoom.getCalls().map((call) => [call.args[0], call.args[1]._id])).to.deep.equal([
			['room-a', 'user-1'],
			['room-b', 'user-1'],
			['room-a', 'user-2'],
			['room-b', 'user-2'],
		]);
		expect(logError.calledOnce).to.be.true;
		expect(logError.firstCall.args[0]).to.include({ teamId: 'team-id', roomId: 'room-a', userId: 'user-1', err: error });
		expect(broadcast.calledOnceWith('notify.ephemeralMessage', 'inviter', 'team-main-room')).to.be.true;
		expect(broadcast.firstCall.args[3]).to.deep.equal({
			msg: 'User_not_added_to_team_default_rooms\n- #room-a: Something_went_wrong',
			mentions: [{ _id: 'user-1', username: 'user-1', type: 'user' }],
			channels: [{ _id: 'room-a', name: 'room-a', fname: undefined }],
		});
		expect(translate.calledWithMatch('User_not_added_to_team_default_rooms', { username: 'user-1' })).to.be.true;
		expect(translate.getCalls().every((call) => call.args[1].lng === 'pt-BR')).to.be.true;
	});

	it('should name only the failed default rooms the inviter can access', async () => {
		addUserToRoom.rejects(new Error('room-add-failed'));
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () =>
				Promise.resolve([
					{ _id: 'room-a', name: 'room-a', t: 'c' },
					{ _id: 'hidden-room', name: 'hidden-room', t: 'p' },
				]),
		});
		Users.findActiveByIds.returns({
			toArray: () => Promise.resolve([{ _id: 'user-1', username: 'user-1' }]),
		});
		const inviter = { _id: 'inviter', language: 'pt-BR', roles: ['user'] };
		Users.findOneById.resolves(inviter);
		Team.findOneById.resolves({ roomId: 'team-main-room' });
		canAccessRoom.withArgs(sinon.match({ _id: 'hidden-room' })).resolves(false);

		await service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [{ userId: 'user-1' }]);

		expect(Users.findOneById.calledOnceWithExactly('inviter')).to.be.true;
		expect(canAccessRoom.firstCall.args[1]).to.equal(inviter);
		expect(broadcast.firstCall.args[3].msg).to.equal('User_not_added_to_team_default_rooms\n- #room-a: Something_went_wrong');
		expect(broadcast.firstCall.args[3].channels).to.deep.equal([{ _id: 'room-a', name: 'room-a', fname: undefined }]);
	});

	it('should group the failed default rooms by the reason they could not be joined', async () => {
		const guestLimit = { errorType: 'Meteor.Error', error: 'error-max-rooms-per-guest-reached', reason: 'Limit reached' };
		const errors: Record<string, unknown> = {
			'room-a': guestLimit,
			'room-b': { errorType: 'Meteor.Error', error: 'error-app-prevented', reason: 'Blocked by an app' },
			'room-c': guestLimit,
			'room-d': new Error('db-down'),
		};
		addUserToRoom.callsFake((rid: string) => Promise.reject(errors[rid]));
		translationExists.withArgs('error-max-rooms-per-guest-reached').returns(true);
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () => Promise.resolve(['room-a', 'room-b', 'room-c', 'room-d'].map((name) => ({ _id: name, name }))),
		});
		Users.findActiveByIds.returns({
			toArray: () => Promise.resolve([{ _id: 'user-1', username: 'user-1' }]),
		});
		Users.findOneById.resolves({ _id: 'inviter' });
		Team.findOneById.resolves({ roomId: 'team-main-room' });

		await service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [{ userId: 'user-1' }]);

		expect(broadcast.calledOnce).to.be.true;
		expect(broadcast.firstCall.args[3].msg).to.equal(
			[
				'User_not_added_to_team_default_rooms',
				'- #room-a and #room-c: error-max-rooms-per-guest-reached',
				'- #room-b: Blocked by an app',
				'- #room-d: Something_went_wrong',
			].join('\n'),
		);
	});

	it('should still resolve when telling the inviter about the failed default rooms fails', async () => {
		addUserToRoom.rejects(new Error('room-add-failed'));
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () => Promise.resolve([{ _id: 'room-a', name: 'room-a' }]),
		});
		Users.findActiveByIds.returns({
			toArray: () =>
				Promise.resolve([
					{ _id: 'user-1', username: 'user-1' },
					{ _id: 'user-2', username: 'user-2' },
				]),
		});
		Users.findOneById.rejects(new Error('db-down'));

		await service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [
			{ userId: 'user-1' },
			{ userId: 'user-2' },
		]);

		expect(addUserToRoom.callCount).to.equal(2);
		expect(broadcast.called).to.be.false;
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

	it('should keep adding the remaining team members when one cannot join a room made default', async () => {
		const error = new Error('room-add-failed');
		Rooms.findOneById.resolves({ _id: 'room-a', teamId: 'team-id', usersCount: 1, u: { _id: 'owner' } });
		Users.findOneById.resolves({ _id: 'caller', username: 'caller' });
		const members = sinon.stub(service, 'members').resolves({
			records: [{ user: { _id: 'user-1', username: 'user-1' } }, { user: { _id: 'user-2', username: 'user-2' } }],
		});
		addUserToRoom.withArgs('room-a', sinon.match({ _id: 'user-1' })).rejects(error);

		try {
			const room = await service.updateRoom('caller', 'room-a', true, true);

			expect(addUserToRoom.getCalls().map((call) => call.args[1]._id)).to.deep.equal(['user-1', 'user-2']);
			expect(room.usersCount).to.equal(2);
			expect(logError.firstCall.args[0]).to.include({ teamId: 'team-id', roomId: 'room-a', userId: 'user-1', err: error });
		} finally {
			members.restore();
		}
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
