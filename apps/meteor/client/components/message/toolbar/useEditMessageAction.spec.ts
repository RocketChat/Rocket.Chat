import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { useEditMessageAction } from './useEditMessageAction';
import { createFakeMessage, createFakeRoom, createFakeSubscription, createFakeUser } from '../../../../tests/mocks/data';

const currentUser = createFakeUser({
	_id: 'current-user-id',
	username: 'currentuser',
});

const otherUserId = 'other-user-id';

const oldMessage = createFakeMessage({
	_id: 'old-message-id',
	rid: 'room-id',
	u: {
		_id: currentUser._id,
		username: currentUser.username,
		name: currentUser.name,
	},
	ts: new Date(Date.now() - 15 * 60 * 1000),
});

const subscription = createFakeSubscription({
	rid: 'room-id',
	t: 'd',
});

describe('useEditMessageAction', () => {
	it('should allow editing an old message in a self-DM past Message_AllowEditing_BlockEditInMinutes', () => {
		const selfDmRoom = createFakeRoom({
			_id: 'room-id',
			t: 'd',
			uids: [currentUser._id],
		});

		const { result } = renderHook(() => useEditMessageAction(oldMessage, { room: selfDmRoom, subscription }), {
			wrapper: mockAppRoot()
				.withUser(currentUser)
				.withSetting('Message_AllowEditing', true)
				.withSetting('Message_AllowEditing_BlockEditInMinutes', 10)
				.build(),
		});

		expect(result.current).not.toBeNull();
		expect(result.current?.id).toBe('edit-message');
	});

	it('should allow editing an old message in a legacy self-DM with duplicate uids', () => {
		const legacySelfDmRoom = createFakeRoom({
			_id: 'room-id',
			t: 'd',
			uids: [currentUser._id, currentUser._id],
		});

		const { result } = renderHook(() => useEditMessageAction(oldMessage, { room: legacySelfDmRoom, subscription }), {
			wrapper: mockAppRoot()
				.withUser(currentUser)
				.withSetting('Message_AllowEditing', true)
				.withSetting('Message_AllowEditing_BlockEditInMinutes', 10)
				.build(),
		});

		expect(result.current).not.toBeNull();
		expect(result.current?.id).toBe('edit-message');
	});

	it('should return null for an old message in a two-person DM past Message_AllowEditing_BlockEditInMinutes', () => {
		const twoPersonDmRoom = createFakeRoom({
			_id: 'room-id',
			t: 'd',
			uids: [currentUser._id, otherUserId],
		});

		const { result } = renderHook(() => useEditMessageAction(oldMessage, { room: twoPersonDmRoom, subscription }), {
			wrapper: mockAppRoot()
				.withUser(currentUser)
				.withSetting('Message_AllowEditing', true)
				.withSetting('Message_AllowEditing_BlockEditInMinutes', 10)
				.build(),
		});

		expect(result.current).toBeNull();
	});
});
