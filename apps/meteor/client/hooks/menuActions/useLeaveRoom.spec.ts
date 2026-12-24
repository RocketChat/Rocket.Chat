import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { LegacyRoomManager } from '../../lib/LegacyRoomManager';
import { useLeaveRoomAction } from './useLeaveRoom';

const mockRoomManager: { opened: string | undefined } = { opened: undefined };

jest.mock('../../lib/RoomManager', () => ({
	RoomManager: {
		get opened() {
			return mockRoomManager.opened;
		},
	},
}));
jest.mock('../../lib/LegacyRoomManager', () => ({ LegacyRoomManager: { closeByRid: jest.fn() } }));
jest.mock('../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: { getRoomDirectives: () => ({ getUiText: () => 'leaveWarning' }) },
}));

const navigate = jest.fn();

const askToLeave = (roomOpen: boolean) => {
	const { result } = renderHook(() => useLeaveRoomAction({ rid: 'room-id', type: 'c', name: 'general', roomOpen }), {
		wrapper: mockAppRoot()
			.withRouter({ navigate })
			.withEndpoint('POST', '/v1/channels.leave', () => null as any)
			.build(),
	});
	act(() => result.current());
};

const confirm = async () => {
	await userEvent.click(screen.getByRole('button', { name: 'Leave_room' }));
	await waitFor(() => expect(LegacyRoomManager.closeByRid).toHaveBeenCalledWith('room-id'));
};

describe('useLeaveRoomAction', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		mockRoomManager.opened = undefined;
	});

	it('closes a room left in the background and stays on the current page', async () => {
		askToLeave(false);
		await confirm();

		expect(navigate).not.toHaveBeenCalled();
	});

	it('goes home when the room is on screen', async () => {
		askToLeave(true);
		await confirm();

		expect(navigate).toHaveBeenCalledWith('/home');
	});

	it('goes home when the room was opened while the confirmation was up', async () => {
		askToLeave(false);
		mockRoomManager.opened = 'room-id';
		await confirm();

		expect(navigate).toHaveBeenCalledWith('/home');
	});
});
