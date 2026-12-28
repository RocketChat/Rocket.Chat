import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeRoom, createFakeSubscription } from '../../../../../../../tests/mocks/data';
import { LegacyRoomManager } from '../../../../../../lib/LegacyRoomManager';
import { useRoomLeave } from './useRoomLeave';

const mockRoom = createFakeRoom({ _id: 'room1', t: 'c', name: 'room1', fname: 'Room 1' });
const mockSubscription = createFakeSubscription({ name: 'room1', t: 'c', disableNotifications: false, rid: 'room1' });

jest.mock('../../../../../../../client/lib/LegacyRoomManager', () => ({
	LegacyRoomManager: {
		closeByRid: jest.fn(),
	},
}));

jest.mock('../../../../../../../client/lib/rooms/roomCoordinator', () => ({
	roomCoordinator: {
		getRoomDirectives: () => ({
			getUiText: () => 'leaveWarning',
		}),
	},
}));

it('should return leave function if user has subscription', () => {
	const wrapper = mockAppRoot()
		.withPermission('leave-c')
		.withSubscription({ ...mockSubscription, rid: 'room1' })
		.build();

	const { result } = renderHook(() => useRoomLeave(mockRoom), { wrapper });
	expect(typeof result.current).toBe('function');
});

it('should return null if user does not have subscription', () => {
	const wrapper = mockAppRoot().withPermission('leave-c').build();

	const { result } = renderHook(() => useRoomLeave(mockRoom), { wrapper });
	expect(result.current).toBeNull();
});

it('should close a direct message, which has no name of its own, and go home after leaving it', async () => {
	const navigate = jest.fn();
	const room = createFakeRoom({ _id: 'dm-id', t: 'd', name: undefined });
	const { result } = renderHook(() => useRoomLeave(room), {
		wrapper: mockAppRoot()
			.withRouter({ navigate })
			.withPermission('leave-p')
			.withSubscription({ ...mockSubscription, t: 'd', rid: 'dm-id' })
			.withEndpoint('POST', '/v1/im.leave', () => null as any)
			.build(),
	});

	act(() => result.current?.());
	await userEvent.click(screen.getByRole('button', { name: 'Leave_room' }));

	await waitFor(() => expect(LegacyRoomManager.closeByRid).toHaveBeenCalledWith('dm-id'));
	expect(navigate).toHaveBeenCalledWith('/home');
});
