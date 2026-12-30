import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeRoom } from '../../../../../tests/mocks/data';
import { LegacyRoomManager } from '../../../../lib/LegacyRoomManager';
import { useLeaveTeam } from './useLeaveTeam';

jest.mock('../../../../lib/LegacyRoomManager', () => ({ LegacyRoomManager: { closeByRid: jest.fn() } }));
jest.mock('./LeaveTeam', () => ({
	__esModule: true,
	default: ({ onConfirm }: { onConfirm: (rooms: object) => void }) => (
		<button onClick={() => onConfirm({ 'channel-id': {} })}>confirm</button>
	),
}));

it('closes the main room of the team and the channels left with it', async () => {
	const { result } = renderHook(() => useLeaveTeam(createFakeRoom({ _id: 'main-id', teamId: 'team-id' })), {
		wrapper: mockAppRoot()
			.withEndpoint('POST', '/v1/teams.leave', () => null as any)
			.build(),
	});

	act(() => result.current());
	await userEvent.click(screen.getByRole('button', { name: 'confirm' }));

	await waitFor(() => expect(LegacyRoomManager.closeByRid).toHaveBeenCalledTimes(2));
	expect(jest.mocked(LegacyRoomManager.closeByRid).mock.calls.map(([rid]) => rid)).toEqual(['main-id', 'channel-id']);
});
