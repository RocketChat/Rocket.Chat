import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const canAccessRoomIdAsync = sinon.stub();
const hasPermissionAsync = sinon.stub();
const findRoom = sinon.stub();
const findSubscription = sinon.stub();

let canManageConferenceRoom: typeof import('./canManageConferenceRoom').canManageConferenceRoom;

describe('canManageConferenceRoom', () => {
	const user = { _id: 'user1', roles: ['user'] };

	before(async () => {
		mock.module('../authorization/canAccessRoom', { exports: { canAccessRoomIdAsync } });
		mock.module('../authorization/hasPermission', { exports: { hasPermissionAsync } });
		({ canManageConferenceRoom } = await import('./canManageConferenceRoom'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		mockModel('Rooms', { findOneById: findRoom });
		mockModel('Subscriptions', { findOneByRoomIdAndUserId: findSubscription });
		canAccessRoomIdAsync.reset();
		hasPermissionAsync.reset();
		findRoom.reset();
		findSubscription.reset();
		canAccessRoomIdAsync.resolves(true);
		hasPermissionAsync.resolves(true);
		findRoom.resolves({ t: 'c' });
		findSubscription.resolves(null);
	});

	it('lets someone who sees the room and holds manage-conference-links for it manage its links', async () => {
		expect(await canManageConferenceRoom(user, 'room1')).to.be.true;
		expect(canAccessRoomIdAsync.calledOnceWith('room1', 'user1')).to.be.true;
		expect(hasPermissionAsync.calledOnceWith(user, 'manage-conference-links', 'room1')).to.be.true;
	});

	// An admin holds the permission globally, which alone would reach the links of a private room they are not in.
	it('refuses someone who cannot see the room, whatever their permissions', async () => {
		canAccessRoomIdAsync.resolves(false);

		expect(await canManageConferenceRoom(user, 'room1')).to.be.false;
	});

	it('refuses a member without manage-conference-links for the room', async () => {
		hasPermissionAsync.resolves(false);

		expect(await canManageConferenceRoom(user, 'room1')).to.be.false;
	});

	it('refuses a room that does not exist', async () => {
		findRoom.resolves(null);

		expect(await canManageConferenceRoom(user, 'room1')).to.be.false;
	});

	describe('in a DM', () => {
		beforeEach(() => {
			findRoom.resolves({ t: 'd' });
			hasPermissionAsync.resolves(false);
		});

		it('lets any member manage its links, without manage-conference-links', async () => {
			findSubscription.resolves({ _id: 'sub1' });

			expect(await canManageConferenceRoom(user, 'room1')).to.be.true;
			expect(findSubscription.calledOnceWith('room1', 'user1')).to.be.true;
			expect(hasPermissionAsync.called).to.be.false;
		});

		it('lets someone who is not in it manage its links with manage-conference-links', async () => {
			canAccessRoomIdAsync.resolves(false);
			hasPermissionAsync.resolves(true);

			expect(await canManageConferenceRoom(user, 'room1')).to.be.true;
			expect(hasPermissionAsync.calledOnceWith(user, 'manage-conference-links', 'room1')).to.be.true;
		});

		it('refuses someone who is not in it and lacks manage-conference-links', async () => {
			expect(await canManageConferenceRoom(user, 'room1')).to.be.false;
		});
	});
});
