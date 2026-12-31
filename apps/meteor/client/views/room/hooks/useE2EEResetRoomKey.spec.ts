import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import { withE2EE } from '../../../../tests/mocks/client/fakeE2EE';
import { useE2EEResetRoomKey } from './useE2EEResetRoomKey';

describe('useE2EEResetRoomKey', () => {
	const e2eResetRoomKeyMock = jest.fn().mockResolvedValue({
		e2eKeyId: 'E2E_KEY_ID',
		e2eKey: 'E2E_KEY',
	});
	const resetRoomKeyMock = jest.fn();
	const getRoom = jest.fn();
	const roomId = 'ROOM_ID';

	afterEach(() => {
		jest.clearAllMocks();
	});

	beforeEach(() => {
		getRoom.mockImplementation(() => ({
			resetKey: e2eResetRoomKeyMock,
		}));
	});

	it('should call resetRoomKey endpoint with correct params', async () => {
		const { result } = renderHook(() => useE2EEResetRoomKey(), {
			wrapper: mockAppRoot().wrap(withE2EE({ getRoom })).withEndpoint('POST', '/v1/e2e.resetRoomKey', resetRoomKeyMock).build(),
		});

		await waitFor(() => result.current.mutate({ roomId }));

		expect(getRoom).toHaveBeenCalledTimes(1);
		expect(getRoom).toHaveBeenCalledWith('ROOM_ID');
		expect(e2eResetRoomKeyMock).toHaveBeenCalledTimes(1);

		expect(resetRoomKeyMock).toHaveBeenCalledWith({
			rid: roomId,
			e2eKeyId: 'E2E_KEY_ID',
			e2eKey: 'E2E_KEY',
		});

		await waitFor(() => expect(result.current.status).toBe('success'));
	});

	it('should return an errror if getRoom() does not return correct params', async () => {
		getRoom.mockReturnValue(null);

		const { result } = renderHook(() => useE2EEResetRoomKey(), {
			wrapper: mockAppRoot().wrap(withE2EE({ getRoom })).withEndpoint('POST', '/v1/e2e.resetRoomKey', resetRoomKeyMock).build(),
		});

		await waitFor(() => result.current.mutate({ roomId }));

		expect(getRoom).toHaveBeenCalledTimes(1);
		expect(getRoom).toHaveBeenCalledWith('ROOM_ID');
		expect(e2eResetRoomKeyMock).toHaveBeenCalledTimes(0);

		await waitFor(() => expect(result.current.status).toBe('error'));
	});

	it('should return an errror if resetKey() does not return correct params', async () => {
		const e2eResetRoomKeyMock = jest.fn().mockResolvedValue(null);
		const roomId = 'ROOM_ID';

		getRoom.mockImplementation(() => ({
			resetKey: e2eResetRoomKeyMock,
		}));

		const { result } = renderHook(() => useE2EEResetRoomKey(), {
			wrapper: mockAppRoot().wrap(withE2EE({ getRoom })).withEndpoint('POST', '/v1/e2e.resetRoomKey', resetRoomKeyMock).build(),
		});

		await waitFor(() => result.current.mutate({ roomId }));

		expect(getRoom).toHaveBeenCalledTimes(1);
		expect(getRoom).toHaveBeenCalledWith('ROOM_ID');
		expect(e2eResetRoomKeyMock).toHaveBeenCalledTimes(1);

		expect(resetRoomKeyMock).toHaveBeenCalledTimes(0);

		await waitFor(() => expect(result.current.status).toBe('error'));
	});

	it('should return an error if resetRoomKey does not resolve', async () => {
		resetRoomKeyMock.mockRejectedValue(new Error('error-e2e-key-reset-in-progress'));
		const { result } = renderHook(() => useE2EEResetRoomKey(), {
			wrapper: mockAppRoot().wrap(withE2EE({ getRoom })).withEndpoint('POST', '/v1/e2e.resetRoomKey', resetRoomKeyMock).build(),
		});

		await waitFor(() => result.current.mutate({ roomId }));

		expect(getRoom).toHaveBeenCalledTimes(1);
		expect(getRoom).toHaveBeenCalledWith('ROOM_ID');
		expect(e2eResetRoomKeyMock).toHaveBeenCalledTimes(1);

		expect(resetRoomKeyMock).toHaveBeenCalledWith({
			rid: roomId,
			e2eKeyId: 'E2E_KEY_ID',
			e2eKey: 'E2E_KEY',
		});

		await waitFor(() => expect(result.current.status).toBe('error'));
	});
});
