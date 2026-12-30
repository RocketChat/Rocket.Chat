import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsStub = { get: sinon.stub() };
const roomsStub = { findOneByNonValidatedName: sinon.stub(), findPrivateRoomsByIdsWithAbacAttributes: sinon.stub() };
const teamStub = {
	listByNames: sinon.stub(),
	listTeamsBySubscriberUserId: sinon.stub(),
	insertMemberOnTeams: sinon.stub(),
	removeMemberFromTeams: sinon.stub(),
};
const subscriptionsStub = { findOneByRoomIdAndUserId: sinon.stub() };
const addUserToRoomStub = sinon.stub();
const removeUserFromRoomStub = sinon.stub();
const loggerStub = { debug: sinon.stub(), error: sinon.stub(), info: sinon.stub(), warn: sinon.stub() };
const usersStub = { findLDAPUsers: sinon.stub() };
const setUserActiveStatusStub = sinon.stub();

class LDAPManagerStub {
	static mapUserData = sinon.stub();

	static getLdapUsername = sinon.stub();
}

let LDAPEEManager: typeof import('./EEManager').LDAPEEManager;

describe('EEManager', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { Abac: {}, Team: teamStub } });
		mock.module('@rocket.chat/license', { exports: { License: { hasModule: () => false } } });
		mock.module('../../../../server/lib/import/definitions/IConversionCallbacks', { exports: {} });
		mock.module('../../../../server/settings', { exports: { settings: settingsStub } });
		mock.module('../../../../server/lib/utils/lib/getValidRoomName', {
			exports: { getValidRoomName: (name: string) => Promise.resolve(name) },
		});
		mock.module('../../../../lib/utils/arrayUtils', {
			exports: { ensureArray: (value: unknown) => (Array.isArray(value) ? value : [value]) },
		});
		mock.module('./Connection', { exports: { LDAPConnection: class {} } });
		mock.module('./Logger', { exports: { logger: loggerStub, searchLogger: loggerStub, mapLogger: loggerStub } });
		mock.module('./Manager', { exports: { LDAPManager: LDAPManagerStub } });
		mock.module('./UserConverter', { exports: { LDAPUserConverter: class {} } });
		mock.module('../../../../server/lib/rooms/addUserToRoom', { exports: { addUserToRoom: addUserToRoomStub } });
		mock.module('../../../../server/lib/rooms/createRoom', { exports: { createRoom: sinon.stub() } });
		mock.module('../../../../server/lib/rooms/removeUserFromRoom', { exports: { removeUserFromRoom: removeUserFromRoomStub } });
		mock.module('../../../../server/lib/users/setUserActiveStatus', { exports: { setUserActiveStatus: setUserActiveStatusStub } });
		mock.module('../syncUserRoles', { exports: { syncUserRoles: sinon.stub() } });
		mock.module('./copyCustomFieldsLDAP', { exports: { copyCustomFieldsLDAP: sinon.stub() } });
		({ LDAPEEManager } = await import('./EEManager'));
	});

	after(() => mock.restoreAll());

	const user = { _id: 'userId', username: 'john' };

	const channelsMap = {
		groupA: 'channel-a',
		deadGroup: 'missing-channel',
		groupB: 'channel-b',
	};

	const setupSettings = (map: Record<string, string>) => {
		settingsStub.get.reset();
		settingsStub.get.withArgs('LDAP_Sync_User_Data_Channels').returns(true);
		settingsStub.get.withArgs('LDAP_Sync_User_Data_Channels_Enforce_AutoChannels').returns(true);
		settingsStub.get.withArgs('LDAP_Sync_User_Data_ChannelsMap').returns(JSON.stringify(map));
		settingsStub.get.withArgs('LDAP_Sync_User_Data_Channels_Filter').returns('');
		settingsStub.get.withArgs('LDAP_Sync_User_Data_Channels_BaseDN').returns('');
		settingsStub.get.withArgs('LDAP_Sync_User_Data_Channels_GroupMembershipValidationStrategy').returns('once');
		settingsStub.get.withArgs('ABAC_Enabled').returns(false);
	};

	const syncUserChannels = (ldapUserGroups: string[]) => {
		const groupsStub = sinon.stub(LDAPEEManager as any, 'getLdapGroupsByUsername').resolves(ldapUserGroups);
		return (LDAPEEManager as any).syncUserChannels({}, user, 'dn').finally(() => groupsStub.restore());
	};

	describe('LDAPEEManager syncUserChannels', () => {
		before(() => {
			mockModel('Users', usersStub);
			mockModel('Subscriptions', subscriptionsStub);
			mockModel('Rooms', roomsStub);
		});

		beforeEach(() => {
			roomsStub.findOneByNonValidatedName.reset();
			subscriptionsStub.findOneByRoomIdAndUserId.reset();
			addUserToRoomStub.reset();
			removeUserFromRoomStub.reset();
			setupSettings(channelsMap);

			roomsStub.findOneByNonValidatedName.withArgs('channel-a').resolves({ _id: 'ridA' });
			roomsStub.findOneByNonValidatedName.withArgs('channel-b').resolves({ _id: 'ridB' });
			roomsStub.findOneByNonValidatedName.withArgs('missing-channel').resolves(null);
			subscriptionsStub.findOneByRoomIdAndUserId.resolves({ _id: 'subId' });
		});

		it('should remove the user from remaining channels when an earlier mapped channel cannot be resolved', async () => {
			await syncUserChannels(['groupA']);

			expect(addUserToRoomStub.calledWith('ridA', user)).to.be.true;
			expect(removeUserFromRoomStub.calledWith('ridB', user)).to.be.true;
		});

		it('should skip Team channels on removal without aborting the rest of the pass', async () => {
			roomsStub.findOneByNonValidatedName.withArgs('missing-channel').resolves({ _id: 'ridTeam', teamMain: true });

			await syncUserChannels(['groupA']);

			expect(removeUserFromRoomStub.calledWith('ridTeam', user)).to.be.false;
			expect(removeUserFromRoomStub.calledWith('ridB', user)).to.be.true;
		});

		it('should keep a channel that was added in the same sync when another group maps it for removal, and still remove the rest', async () => {
			setupSettings({ groupA: 'channel-a', groupB: 'channel-a', groupC: 'channel-c' });
			roomsStub.findOneByNonValidatedName.withArgs('channel-c').resolves({ _id: 'ridC' });

			await syncUserChannels(['groupA']);

			expect(addUserToRoomStub.calledWith('ridA', user)).to.be.true;
			expect(removeUserFromRoomStub.calledWith('ridA', user)).to.be.false;
			expect(removeUserFromRoomStub.calledWith('ridC', user)).to.be.true;
		});

		it('should keep adding and removing channels when an unresolved channel fails to be created on the add pass', async () => {
			sinon.stub(LDAPEEManager as any, 'createRoomForSync').resolves(undefined);

			try {
				await syncUserChannels(['deadGroup', 'groupA']);
			} finally {
				((LDAPEEManager as any).createRoomForSync as sinon.SinonStub).restore();
			}

			expect(addUserToRoomStub.calledWith('ridA', user)).to.be.true;
			expect(removeUserFromRoomStub.calledWith('ridB', user)).to.be.true;
		});
	});

	describe('LDAPEEManager syncUserTeams', () => {
		const syncUserTeams = (ldapUserTeams: string[]) => {
			const groupsStub = sinon.stub(LDAPEEManager as any, 'getLdapGroupsByUsername').resolves(ldapUserTeams);
			return (LDAPEEManager as any).syncUserTeams({ options: { baseDN: '' } }, user, 'dn', true).finally(() => groupsStub.restore());
		};

		before(() => mockModel('Rooms', roomsStub));

		beforeEach(() => {
			Object.values(teamStub).forEach((stub) => stub.reset());
			roomsStub.findPrivateRoomsByIdsWithAbacAttributes.reset();
			settingsStub.get.reset();
			settingsStub.get.withArgs('LDAP_Enable_LDAP_Groups_To_RC_Teams').returns(true);
			settingsStub.get
				.withArgs('LDAP_Groups_To_Rocket_Chat_Teams')
				.returns(JSON.stringify({ groupA: 'team-a', groupB: ['team-b', 'team-c'], groupD: 'team-d', groupE: 'team-e' }));
			teamStub.listByNames.resolves(['a', 'b', 'c', 'd', 'e'].map((id) => ({ _id: id, name: `team-${id}`, roomId: `room-${id}` })));
			teamStub.listTeamsBySubscriberUserId.resolves([{ teamId: 'b' }, { teamId: 'd' }, { teamId: 'unmapped' }]);
		});

		it('should add the missing teams of the user groups and remove only the mapped teams of other groups', async () => {
			await syncUserTeams(['groupA', 'groupB']);

			sinon.assert.calledOnceWithExactly(teamStub.insertMemberOnTeams, 'userId', ['a', 'c']);
			sinon.assert.calledOnceWithExactly(teamStub.removeMemberFromTeams, 'userId', ['d']);
		});

		it('should add every team and remove none when the user is in no team', async () => {
			teamStub.listTeamsBySubscriberUserId.resolves([]);

			await syncUserTeams(['groupA', 'groupB']);

			sinon.assert.calledOnceWithExactly(teamStub.insertMemberOnTeams, 'userId', ['a', 'b', 'c']);
			sinon.assert.calledOnceWithExactly(teamStub.removeMemberFromTeams, 'userId', []);
		});

		it('should not add teams whose room is managed by ABAC', async () => {
			settingsStub.get.withArgs('ABAC_Enabled').returns(true);
			roomsStub.findPrivateRoomsByIdsWithAbacAttributes.returns({
				map: (transform: (room: { teamId: string }) => string) => ({ toArray: async () => [{ teamId: 'a' }].map(transform) }),
			});

			await syncUserTeams(['groupA', 'groupB']);

			expect(roomsStub.findPrivateRoomsByIdsWithAbacAttributes.firstCall.args[0]).to.deep.equal(['room-a', 'room-c']);
			sinon.assert.calledOnceWithExactly(teamStub.insertMemberOnTeams, 'userId', ['c']);
			sinon.assert.calledOnceWithExactly(teamStub.removeMemberFromTeams, 'userId', ['d']);
		});

		it('should change no team when ABAC manages every team to add', async () => {
			settingsStub.get.withArgs('ABAC_Enabled').returns(true);
			roomsStub.findPrivateRoomsByIdsWithAbacAttributes.returns({
				map: (transform: (room: { teamId: string }) => string) => ({
					toArray: async () => [{ teamId: 'a' }, { teamId: 'c' }].map(transform),
				}),
			});

			await syncUserTeams(['groupA', 'groupB']);

			sinon.assert.notCalled(teamStub.insertMemberOnTeams);
			sinon.assert.notCalled(teamStub.removeMemberFromTeams);
		});
	});

	describe('LDAPEEManager updateExistingUsers', () => {
		before(() => {
			mockModel('Users', usersStub);
			mockModel('Subscriptions', subscriptionsStub);
			mockModel('Rooms', roomsStub);
		});

		it('should keep updating the remaining users when one of them cannot be mapped', async () => {
			const brokenUser = { username: 'broken' };
			const validUser = { username: 'valid' };
			const brokenEntry = { dn: 'uid=broken,dc=example' };
			const validEntry = { dn: 'uid=valid,dc=example' };
			const validUserData = { username: 'valid' };
			const mapError = new Error('Failed to get email address from LDAP user');
			const ldap = { findOneByUsername: sinon.stub() };
			const converter = { addObjectToMemory: sinon.stub() };

			usersStub.findLDAPUsers.returns({ toArray: async () => [brokenUser, validUser] });
			ldap.findOneByUsername.withArgs('broken').resolves(brokenEntry);
			ldap.findOneByUsername.withArgs('valid').resolves(validEntry);
			LDAPManagerStub.mapUserData.withArgs(brokenEntry).throws(mapError);
			LDAPManagerStub.mapUserData.withArgs(validEntry).returns(validUserData);
			LDAPManagerStub.getLdapUsername.returns('valid');
			loggerStub.error.resetHistory();

			await (LDAPEEManager as any).updateExistingUsers(ldap, converter);

			expect(converter.addObjectToMemory.calledOnceWithExactly(validUserData, { dn: validEntry.dn, username: 'valid' })).to.be.true;
			expect(loggerStub.error.calledWithMatch({ dn: brokenEntry.dn, err: mapError })).to.be.true;
		});

		it('should still deactivate a user that cannot be mapped when LDAP marks the account as disabled', async () => {
			const brokenUser = { _id: 'brokenId', username: 'broken', active: true };
			const brokenEntry = { dn: 'uid=broken,dc=example', userAccountControl: 2 };
			const ldap = { findOneByUsername: sinon.stub().resolves(brokenEntry) };
			const converter = { addObjectToMemory: sinon.stub() };

			usersStub.findLDAPUsers.returns({ toArray: async () => [brokenUser] });
			LDAPManagerStub.mapUserData.withArgs(brokenEntry).throws(new Error('Failed to get email address from LDAP user'));
			settingsStub.get.reset();
			settingsStub.get.withArgs('LDAP_Sync_User_Active_State').returns('disable');
			setUserActiveStatusStub.reset();
			setUserActiveStatusStub.resolves();

			await (LDAPEEManager as any).updateExistingUsers(ldap, converter);

			expect(converter.addObjectToMemory.called).to.be.false;
			expect(setUserActiveStatusStub.calledOnceWithExactly('brokenId', false, true)).to.be.true;
		});

		it('should keep updating the remaining users when deactivating a user that cannot be mapped fails', async () => {
			const brokenUser = { _id: 'brokenId', username: 'broken', active: true };
			const validUser = { username: 'valid' };
			const brokenEntry = { dn: 'uid=broken,dc=example', userAccountControl: 2 };
			const validEntry = { dn: 'uid=valid,dc=example' };
			const validUserData = { username: 'valid' };
			const deactivateError = new Error('error-action-not-allowed');
			const ldap = { findOneByUsername: sinon.stub() };
			const converter = { addObjectToMemory: sinon.stub() };

			usersStub.findLDAPUsers.returns({ toArray: async () => [brokenUser, validUser] });
			ldap.findOneByUsername.withArgs('broken').resolves(brokenEntry);
			ldap.findOneByUsername.withArgs('valid').resolves(validEntry);
			LDAPManagerStub.mapUserData.withArgs(brokenEntry).throws(new Error('Failed to get email address from LDAP user'));
			LDAPManagerStub.mapUserData.withArgs(validEntry).returns(validUserData);
			LDAPManagerStub.getLdapUsername.returns('valid');
			settingsStub.get.reset();
			settingsStub.get.withArgs('LDAP_Sync_User_Active_State').returns('disable');
			setUserActiveStatusStub.reset();
			setUserActiveStatusStub.rejects(deactivateError);
			loggerStub.error.resetHistory();

			await (LDAPEEManager as any).updateExistingUsers(ldap, converter);

			expect(converter.addObjectToMemory.calledOnceWithExactly(validUserData, { dn: validEntry.dn, username: 'valid' })).to.be.true;
			expect(loggerStub.error.calledWithMatch({ dn: brokenEntry.dn, err: deactivateError })).to.be.true;
		});
	});
});
