import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const FederationMatrix = { findUsersFromDisallowedDomains: sandbox.stub() };
const beforeAddUsersToRoom = { run: sandbox.stub() };
const addUserToRoom = sandbox.stub();
const hasPermissionAsync = sandbox.stub();
const Rooms = { findOneById: sandbox.stub() };
const Users = { findOneByUsernameIgnoringCase: sandbox.stub() };
const Subscriptions = { findOneByRoomIdAndUserId: sandbox.stub() };

const inviter = { _id: 'alice', username: 'alice' };
const room = { _id: 'rid1', t: 'c', federated: true, federation: { version: 1, mrid: '!room:local.test', origin: 'local.test' } };
const users = ['@bob:allowed.test', '@eve:blocked.test'];

let addUsersToRoomMethod: any;

describe('addUsersToRoomMethod in a federated room', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast: sandbox.stub() }, ClientSafeError, FederationMatrix } });
		mock.module('../../lib/authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../../lib/callbacks/beforeAddUserToRoom', { exports: { beforeAddUsersToRoom } });
		mock.module('../../lib/i18n', { exports: { i18n: { t: (key: string) => key } } });
		mock.module('../../lib/rooms/addUserToRoom', { exports: { addUserToRoom } });
		({ addUsersToRoomMethod } = await import('./addUsersToRoom'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sandbox.reset();
		mockModel('Rooms', Rooms);
		mockModel('Users', Users);
		mockModel('Subscriptions', Subscriptions);
		Rooms.findOneById.resolves(room);
		hasPermissionAsync.resolves(true);
		Users.findOneByUsernameIgnoringCase.callsFake(async (username: string) => ({ _id: username, username }));
		Subscriptions.findOneByRoomIdAndUserId.resolves(null);
	});

	it('adds nobody when one of the users is from a domain that is not allowed', async () => {
		FederationMatrix.findUsersFromDisallowedDomains.withArgs(users).resolves(['@eve:blocked.test']);

		const error = await addUsersToRoomMethod('alice', { rid: 'rid1', users }, inviter).catch((e: unknown) => e);

		expect(error).to.include({ error: 'error-federation-domain-not-allowed' });
		expect(beforeAddUsersToRoom.run.called).to.be.false;
		expect(addUserToRoom.called).to.be.false;
	});

	it('adds the users when every domain is allowed', async () => {
		FederationMatrix.findUsersFromDisallowedDomains.resolves([]);

		await addUsersToRoomMethod('alice', { rid: 'rid1', users }, inviter);

		expect(addUserToRoom.callCount).to.equal(2);
	});
});
