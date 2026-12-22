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

const Team = { insertOne: sinon.stub(), updateMainRoomForTeam: sinon.stub(), findOneById: sinon.stub() };

const TeamMember = { insertMany: sinon.stub() };

const Subscriptions = { findOneBannedSubscription: sinon.stub() };

const checkUsernameAvailability = sinon.stub();

const addUserToRoom = sinon.stub();

const filterDefaultChannelsForUser = sinon.stub();

const logError = sinon.stub();

const broadcast = sinon.stub();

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
				ClientSafeError: class extends Error {
					errorType = 'Meteor.Error';

					constructor(
						public error: string,
						public reason?: string,
					) {
						super(reason);
					}
				},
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
		mock.module('../../lib/i18n', {
			exports: {
				i18n: {
					t: (key: string, { lng, defaultValue }: { lng: string; defaultValue?: string }) =>
						key === 'error-app-prevented' ? defaultValue : `${lng}:${key}`,
				},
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
		addUserToRoom.resolves(true);
		Rooms.findDefaultRoomsForTeam.reset();
		Rooms.findOneById.reset();
		Rooms.unsetTeamId.reset();
		Users.findActiveByIds.reset();
		Message.saveSystemMessage.reset();
		filterDefaultChannelsForUser.reset();
		logError.reset();
		broadcast.reset();
		canAccessRoom.reset();
		Subscriptions.findOneBannedSubscription.reset();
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
			toArray: () => Promise.resolve([{ _id: 'room-a' }, { _id: 'room-b' }]),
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

		expect(addUserToRoom.getCalls().map((call) => [call.args[0], call.args[1]._id])).to.deep.equal([
			['room-a', 'user-1'],
			['room-b', 'user-1'],
			['room-a', 'user-2'],
			['room-b', 'user-2'],
		]);
		expect(logError.calledOnce).to.be.true;
		expect(logError.firstCall.args[0]).to.include({ teamId: 'team-id', roomId: 'room-a', userId: 'user-1', err: error });
	});

	it('should tell the inviter which default rooms the member could not join and why, without naming rooms the inviter cannot access', async () => {
		const refusals = {
			'by-app': { errorType: 'Meteor.Error', error: 'error-app-prevented', reason: 'refused by app' },
			'by-bug': new Error('internal detail'),
			'hidden': { errorType: 'Meteor.Error', error: 'error-app-prevented', reason: 'secret' },
		};
		Object.entries(refusals).forEach(([rid, error]) => addUserToRoom.withArgs(rid).rejects(error));
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () => Promise.resolve([...Object.keys(refusals), 'joined'].map((name) => ({ _id: name, name }))),
		});
		Users.findActiveByIds.returns({
			toArray: () => Promise.resolve([{ _id: 'user-1', username: 'user-1' }]),
		});
		Users.findOneById.resolves({ _id: 'inviter', language: 'pt-BR' });
		Team.findOneById.resolves({ _id: 'team-id', roomId: 'team-room' });
		canAccessRoom.callsFake(async ({ _id }: { _id: string }) => _id !== 'hidden');

		await service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [{ userId: 'user-1' }]);

		expect(broadcast.calledOnce).to.be.true;
		expect(broadcast.firstCall.args).to.deep.equal([
			'notify.ephemeralMessage',
			'inviter',
			'team-room',
			{
				msg: ['pt-BR:Team_member_could_not_join_some_channels', '- #by-app: refused by app', '- #by-bug'].join('\n'),
			},
		]);
	});

	it('should keep a banned member out of the default room and tell the inviter', async () => {
		Rooms.findDefaultRoomsForTeam.returns({
			toArray: () => Promise.resolve([{ _id: 'banned-room', name: 'banned-room' }]),
		});
		Users.findActiveByIds.returns({
			toArray: () => Promise.resolve([{ _id: 'user-1', username: 'user-1' }]),
		});
		Users.findOneById.resolves({ _id: 'inviter', language: 'en' });
		Team.findOneById.resolves({ _id: 'team-id', roomId: 'team-room' });
		canAccessRoom.resolves(true);
		Subscriptions.findOneBannedSubscription.withArgs('banned-room', 'user-1').resolves({ _id: 'subscription' });

		await service.addMembersToDefaultRooms({ _id: 'inviter', username: 'inviter' }, 'team-id', [{ userId: 'user-1' }]);

		expect(addUserToRoom.called).to.be.false;
		expect(broadcast.firstCall.args[3].msg).to.equal(
			'en:Team_member_could_not_join_some_channels\n- #banned-room: en:error-user-is-banned',
		);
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
		expect(broadcast.called).to.be.false;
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
