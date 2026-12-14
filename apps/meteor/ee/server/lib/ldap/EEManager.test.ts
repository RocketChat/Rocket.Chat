import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsStub = { get: sinon.stub() };
const roomsStub = { findOneByNonValidatedName: sinon.stub() };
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
		mock.module('@rocket.chat/core-services', { exports: { Abac: {}, Team: {} } });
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

	describe('LDAPEEManager group membership checked for each group', () => {
		const missingSetupMessage = 'Please setup LDAP Group Filter and LDAP Group BaseDN in LDAP Settings.';
		const ldap = { searchRaw: sinon.stub() };

		const useGroupSearch = (baseDN: string, filter: string) => {
			settingsStub.get.withArgs('LDAP_Sync_User_Data_Channels_GroupMembershipValidationStrategy').returns('each_group');
			settingsStub.get.withArgs('LDAP_Sync_User_Data_Channels_BaseDN').returns(baseDN);
			settingsStub.get.withArgs('LDAP_Sync_User_Data_Channels_Filter').returns(filter);
		};

		const syncUsers = async (count: number) => {
			for (let i = 0; i < count; i++) {
				await (LDAPEEManager as any).syncUserChannels(ldap, { _id: `user${i}`, username: `user${i}` }, `uid=user${i}`);
			}
		};

		const missingSetupReports = () => loggerStub.error.getCalls().filter((call) => call.args[0] === missingSetupMessage).length;

		before(() => {
			mockModel('Users', usersStub);
			mockModel('Subscriptions', subscriptionsStub);
			mockModel('Rooms', roomsStub);
		});

		beforeEach(() => {
			(LDAPEEManager as any).reportedMissingGroupSearch?.clear();
			loggerStub.error.resetHistory();
			ldap.searchRaw.reset();
			ldap.searchRaw.resolves([]);
			roomsStub.findOneByNonValidatedName.reset();
			roomsStub.findOneByNonValidatedName.resolves(null);
			setupSettings(channelsMap);
		});

		it('should report a missing group filter or base DN once, not for every group of every user', async () => {
			useGroupSearch('', '');

			await syncUsers(3);

			expect(missingSetupReports()).to.equal(1);
			expect(ldap.searchRaw.called).to.be.false;
		});

		it('should report a different incomplete setup again', async () => {
			useGroupSearch('', '');
			await syncUsers(1);

			useGroupSearch('', '(member=#{userdn})');
			await syncUsers(1);

			expect(missingSetupReports()).to.equal(2);
		});

		it('should search each group once the filter and base DN are set', async () => {
			useGroupSearch('ou=groups,dc=example', '(&(cn=#{groupName})(member=#{userdn}))');

			await syncUsers(1);

			expect(ldap.searchRaw.callCount).to.equal(Object.keys(channelsMap).length);
			expect(missingSetupReports()).to.equal(0);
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
