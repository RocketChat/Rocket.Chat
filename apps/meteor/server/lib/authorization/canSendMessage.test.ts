import { rejects } from 'node:assert/strict';
import { after, before, describe, it, mock } from 'node:test';

import type { IRoom } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';

import type * as CanSendMessage from './canSendMessage';

describe('room message permissions', () => {
	const user = { uid: 'user', username: 'alice', type: 'user' } as const;
	const room: IRoom = {
		_id: 'room' as IRoom['_id'],
		t: 'p',
		u: { _id: user.uid, username: user.username },
		msgs: 0,
		usersCount: 1,
		_updatedAt: new Date(),
	};
	const access = mock.fn(async () => true);
	let permissions: typeof CanSendMessage;

	before(async () => {
		mockModel('Rooms', { findOneById: async () => null });
		mockModel('Subscriptions', { findOneByRoomIdAndUserId: async () => ({ blocked: true }) });
		mock.module('./canAccessRoom', { exports: { canAccessRoomAsync: access } });
		mock.module('./hasPermission', { exports: { hasPermissionAsync: async () => false } });
		mock.module('../rooms/roomCoordinator', {
			exports: {
				roomCoordinator: { getRoomDirectives: () => ({ allowMemberAction: ({ t }: IRoom) => t === 'd' }) },
			},
		});
		// Load the permission checks against this suite's authorization services.
		permissions = await import('./canSendMessage');
	});

	after(() => mock.restoreAll());

	it('preserves the public error for each explicit denial', async () => {
		const { RoomMessagePermissionError, canSendMessageAsync, validateRoomMessagePermissionsAsync } = permissions;
		const denied = (message: string) => (error: unknown) => error instanceof RoomMessagePermissionError && error.message === message;
		await rejects(canSendMessageAsync(room._id, user), denied('error-invalid-room'));
		await rejects(validateRoomMessagePermissionsAsync(null, user), denied('error-invalid-room'));
		await rejects(validateRoomMessagePermissionsAsync({ ...room, archived: true }, user), denied('room_is_archived'));
		access.mock.mockImplementationOnce(async () => false);
		await rejects(validateRoomMessagePermissionsAsync(room, user), denied('error-not-allowed'));
		await rejects(validateRoomMessagePermissionsAsync({ ...room, t: 'd' }, user), denied('room_is_blocked'));
		await rejects(
			validateRoomMessagePermissionsAsync({ ...room, ro: true }, user),
			denied("You can't send messages because the room is readonly."),
		);
		await rejects(validateRoomMessagePermissionsAsync({ ...room, muted: ['alice'] }, user), denied('You_have_been_muted'));
	});

	it('propagates a failed permission lookup even when its text matches a denial', async () => {
		const failure = new Error('error-not-allowed');
		access.mock.mockImplementationOnce(async () => {
			throw failure;
		});
		await rejects(permissions.validateRoomMessagePermissionsAsync(room, user), (error) => error === failure);
	});
});
