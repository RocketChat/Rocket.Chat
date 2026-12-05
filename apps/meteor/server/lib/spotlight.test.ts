import { before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const canAccessRoomAsyncMock = sinon.stub();
const hasAllPermissionAsyncMock = sinon.stub();
const hasPermissionAsyncMock = sinon.stub();
const settingsGetMock = sinon.stub();
const teamSearchMock = sinon.stub();

const modelsMock = {
	Rooms: {
		findOneById: sinon.stub(),
	},
	Subscriptions: {
		findConnectedUsersExcept: sinon.stub(),
		findByRoomId: sinon.stub(),
		findByUserIdAndTypes: sinon.stub(),
	},
	Users: {
		findOneByUsernameAndRoomIgnoringCase: sinon.stub(),
		findOneByUsernameIgnoringCase: sinon.stub(),
		findByActiveUsersExcept: sinon.stub(),
	},
};

let Spotlight: typeof import('./spotlight').Spotlight;

before(async () => {
	mock.module('@rocket.chat/core-services', {
		exports: { Team: { search: teamSearchMock } },
	});
	mock.module('./authorization', {
		exports: { canAccessRoomAsync: canAccessRoomAsyncMock, roomAccessAttributes: {} },
	});
	mock.module('../settings', {
		exports: { settings: { get: settingsGetMock } },
	});
	mock.module('./authorization/hasPermission', {
		exports: { hasPermissionAsync: hasPermissionAsyncMock, hasAllPermissionAsync: hasAllPermissionAsyncMock },
	});
	mock.module('./rooms/roomCoordinator', {
		exports: { roomCoordinator: { searchableRoomTypes: () => ['c'] } },
	});
	mock.module('../database/readSecondaryPreferred', {
		exports: { readSecondaryPreferred: () => 'secondaryPreferred' },
	});
	mock.module('../database/utils', {
		exports: { db: {} },
	});

	({ Spotlight } = await import('./spotlight'));
});

describe('Spotlight.searchUsers', () => {
	before(() => {
		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('Users', modelsMock.Users);
	});

	beforeEach(() => {
		canAccessRoomAsyncMock.reset();
		hasAllPermissionAsyncMock.reset();
		hasPermissionAsyncMock.reset();
		settingsGetMock.reset();
		teamSearchMock.reset();
		modelsMock.Rooms.findOneById.reset();
		modelsMock.Subscriptions.findConnectedUsersExcept.reset();
		modelsMock.Subscriptions.findByRoomId.reset();
		modelsMock.Subscriptions.findByUserIdAndTypes.reset();
		modelsMock.Users.findOneByUsernameAndRoomIgnoringCase.reset();
		modelsMock.Users.findOneByUsernameIgnoringCase.reset();
		modelsMock.Users.findByActiveUsersExcept.reset();

		settingsGetMock.callsFake((key: string) => {
			switch (key) {
				case 'Number_of_users_autocomplete_suggestions':
					return 5;
				case 'UI_Use_Real_Name':
					return false;
				case 'Accounts_SearchFields':
					return 'username,name';
				case 'Troubleshoot_Disable_Teams_Mention':
					return true;
				default:
					return undefined;
			}
		});

		modelsMock.Rooms.findOneById.resolves({ _id: 'room-1', t: 'c' });
		modelsMock.Users.findByActiveUsersExcept.returns({ toArray: sinon.stub().resolves([]) });
		modelsMock.Subscriptions.findConnectedUsersExcept.resolves([]);
		teamSearchMock.resolves([]);
	});

	it('should return exact-match insider user when not in usernames', async () => {
		const insider = { _id: 'user-alice', username: 'alice', name: 'Alice' };
		hasAllPermissionAsyncMock.resolves(false);
		canAccessRoomAsyncMock.resolves(true);
		modelsMock.Users.findOneByUsernameAndRoomIgnoringCase.resolves(insider);

		const spotlight = new Spotlight();
		const result = await spotlight.searchUsers({
			userId: 'requester-1',
			rid: 'room-1',
			text: 'alice',
			usernames: ['bob'],
			mentions: false,
		});

		expect(result).to.deep.equal([insider]);
	});

	it('should exclude exact-match insider user when in usernames (exact and different casing)', async () => {
		const insider = { _id: 'user-alice', username: 'Alice', name: 'Alice' };
		hasAllPermissionAsyncMock.resolves(false);
		canAccessRoomAsyncMock.resolves(true);
		modelsMock.Users.findOneByUsernameAndRoomIgnoringCase.resolves(insider);

		const spotlight = new Spotlight();

		const exactCaseResult = await spotlight.searchUsers({
			userId: 'requester-1',
			rid: 'room-1',
			text: 'Alice',
			usernames: ['Alice'],
			mentions: false,
		});
		expect(exactCaseResult).to.deep.equal([]);

		const differentCaseResult = await spotlight.searchUsers({
			userId: 'requester-1',
			rid: 'room-1',
			text: 'alice',
			usernames: ['alice'],
			mentions: false,
		});
		expect(differentCaseResult).to.deep.equal([]);
	});

	it('should not re-add excluded user via outsider exact-match when insider exact-match is excluded', async () => {
		const user = { _id: 'user-alice', username: 'Alice', name: 'Alice' };
		hasAllPermissionAsyncMock.resolves(true);
		canAccessRoomAsyncMock.resolves(true);
		modelsMock.Users.findOneByUsernameAndRoomIgnoringCase.resolves(user);
		modelsMock.Users.findOneByUsernameIgnoringCase.resolves({ ...user });

		const spotlight = new Spotlight();
		const result = await spotlight.searchUsers({
			userId: 'requester-1',
			rid: 'room-1',
			text: 'alice',
			usernames: ['alice'],
			mentions: false,
		});

		expect(result).to.deep.equal([]);
	});

	it('should return exact-match outsider user when canListOutsiders is true and not in usernames', async () => {
		const outsider = { _id: 'user-charlie', username: 'charlie', name: 'Charlie' };
		hasAllPermissionAsyncMock.resolves(true);
		canAccessRoomAsyncMock.resolves(true);
		modelsMock.Users.findOneByUsernameAndRoomIgnoringCase.resolves(null);
		modelsMock.Users.findOneByUsernameIgnoringCase.resolves({ ...outsider });

		const spotlight = new Spotlight();
		const result = await spotlight.searchUsers({
			userId: 'requester-1',
			rid: 'room-1',
			text: 'charlie',
			usernames: ['bob'],
			mentions: false,
		});

		expect(result).to.deep.equal([{ ...outsider, outside: true }]);
	});

	it('should work without throwing when usernames is undefined', async () => {
		const insider = { _id: 'user-alice', username: 'alice', name: 'Alice' };
		hasAllPermissionAsyncMock.resolves(false);
		canAccessRoomAsyncMock.resolves(true);
		modelsMock.Users.findOneByUsernameAndRoomIgnoringCase.resolves(insider);

		const spotlight = new Spotlight();
		const result = await spotlight.searchUsers({
			userId: 'requester-1',
			rid: 'room-1',
			text: 'alice',
			usernames: undefined,
			mentions: false,
		});

		expect(result).to.deep.equal([insider]);
	});
});
