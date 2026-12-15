import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import { e2e } from '../../../lib/e2ee';
import { useE2EEResetRoomKey } from './useE2EEResetRoomKey';

jest.mock('../../../lib/e2ee', () => ({
	e2e: {
		getInstanceByRoomId: jest.fn(),
	},
}));

describe('useE2EEResetRoomKey', () => {
	const getInstance = jest.mocked(e2e.getInstanceByRoomId);
	const roomId = 'ROOM_ID';
	const wrapper = mockAppRoot().build();

	afterEach(() => {
		jest.resetAllMocks();
	});

	it('waits for the room to complete the reset', async () => {
		const resetRoomKey = jest.fn().mockResolvedValue(undefined);
		getInstance.mockResolvedValue({ resetRoomKey } as unknown as Awaited<ReturnType<typeof getInstance>>);
		const { result } = renderHook(() => useE2EEResetRoomKey(), { wrapper });

		await waitFor(() => result.current.mutate({ roomId }));

		expect(getInstance).toHaveBeenCalledWith(roomId);
		expect(resetRoomKey).toHaveBeenCalledTimes(1);
		await waitFor(() => expect(result.current.status).toBe('success'));
	});

	it('reports failure if there is no E2EE room instance', async () => {
		getInstance.mockResolvedValue(null);
		const { result } = renderHook(() => useE2EEResetRoomKey(), { wrapper });

		await waitFor(() => result.current.mutate({ roomId }));

		await waitFor(() => expect(result.current.error).toEqual(new Error('Cannot reset room key')));
	});

	it('reports failure if the room reset rejects', async () => {
		const error = new Error('error-e2e-key-reset-in-progress');
		const resetRoomKey = jest.fn().mockRejectedValue(error);
		getInstance.mockResolvedValue({ resetRoomKey } as unknown as Awaited<ReturnType<typeof getInstance>>);
		const { result } = renderHook(() => useE2EEResetRoomKey(), { wrapper });

		await waitFor(() => result.current.mutate({ roomId }));

		await waitFor(() => expect(result.current.error).toBe(error));
	});
});
