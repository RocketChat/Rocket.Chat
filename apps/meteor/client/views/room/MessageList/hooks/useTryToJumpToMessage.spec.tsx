import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { MutableRefObject } from 'react';
import type { WindowVirtualizerHandle } from 'virtua';

import useTryToJumpToMessage from './useTryToJumpToMessage';
import { RoomHistoryManager } from '../../../../lib/RoomHistoryManager';
import { RoomContext } from '../../contexts/RoomContext';
import { useGoToRoom } from '../../hooks/useGoToRoom';

jest.mock('../../../../lib/RoomHistoryManager', () => ({
	RoomHistoryManager: {
		getSurroundingChannelMessages: jest.fn().mockResolvedValue(undefined),
	},
	useRoomHistoryState: <T,>(_rid: string, selector: (state: { hasMore: boolean; hasMoreNext: boolean; isLoading: boolean }) => T) =>
		selector({ hasMore: false, hasMoreNext: false, isLoading: false }),
}));

jest.mock('../../hooks/useGoToRoom', () => ({
	useGoToRoom: jest.fn(),
}));

jest.mock('../../../../providers/RouterProvider', () => ({
	router: {
		getSearchParameters: jest.fn().mockReturnValue({}),
		navigate: jest.fn(),
	},
}));

const mockedRoomHistoryManager = jest.mocked(RoomHistoryManager);
const mockedGoToRoom = jest.fn().mockResolvedValue(undefined);
const mockedSetIsJumpingToMessage = jest.fn();

beforeEach(() => {
	jest.mocked(useGoToRoom).mockReturnValue(mockedGoToRoom);
	mockedRoomHistoryManager.getSurroundingChannelMessages.mockResolvedValue(undefined);
});

afterEach(() => {
	jest.clearAllMocks();
});

const renderJumpHook = (
	rid: string,
	message: unknown,
	{
		messageIndexById = new Map([['another-msg', 0]]),
		leadingRows = 0,
		scrollToIndex = jest.fn(),
		routeParameters = {},
	}: {
		messageIndexById?: ReadonlyMap<string, number>;
		leadingRows?: number;
		scrollToIndex?: jest.Mock;
		routeParameters?: Record<string, string>;
	} = {},
) =>
	renderHook(
		() =>
			useTryToJumpToMessage({
				rid,
				virtualizerRef: { current: { scrollToIndex } } as unknown as MutableRefObject<WindowVirtualizerHandle | null>,
				setIsJumpingToMessage: mockedSetIsJumpingToMessage,
				messageIndexById,
				leadingRows,
			}),
		{
			wrapper: mockAppRoot()
				.withRouter({ getSearchParameters: () => ({ msg: 'msg-1' }), getRouteParameters: () => routeParameters })
				.withEndpoint('GET', '/v1/chat.getMessage', (() => {
					if (message instanceof Error) {
						throw message;
					}
					return { message };
				}) as any)
				.wrap((children) => (
					<RoomContext.Provider
						value={
							{
								rid,
								room: { _id: rid, t: 'c', name: 'general' },
							} as any
						}
					>
						{children}
					</RoomContext.Provider>
				))
				.build(),
		},
	);

const message = {
	_id: 'msg-1',
	ts: new Date('2024-01-01T00:00:00Z').toISOString(),
	u: { _id: 'user-1', username: 'john' },
	msg: 'Hello',
	_updatedAt: new Date('2024-01-01T00:00:00Z').toISOString(),
};

it('should navigate to the message room when the message belongs to another room', async () => {
	renderJumpHook('room-1', { ...message, rid: 'room-2' });

	await waitFor(() => expect(mockedGoToRoom).toHaveBeenCalledWith('room-2'));

	expect(mockedRoomHistoryManager.getSurroundingChannelMessages).not.toHaveBeenCalled();
});

it('should load surrounding messages in place when the message belongs to the current room', async () => {
	renderJumpHook('room-1', { ...message, rid: 'room-1' });

	await waitFor(() => expect(mockedRoomHistoryManager.getSurroundingChannelMessages).toHaveBeenCalled());

	expect(mockedGoToRoom).not.toHaveBeenCalled();
});

it('should discard the jump when the target message cannot be fetched', async () => {
	renderJumpHook('room-1', new Error('error-invalid-message'));

	await waitFor(() => expect(mockedSetIsJumpingToMessage).toHaveBeenCalledWith(false));

	expect(mockedRoomHistoryManager.getSurroundingChannelMessages).not.toHaveBeenCalled();
	expect(mockedGoToRoom).not.toHaveBeenCalled();
});

it('should not navigate for a cross-room thread message, as it is handled by useTryToJumpToThreadMessage', async () => {
	renderJumpHook('room-1', { ...message, rid: 'room-2', tmid: 'parent-msg-1', tshow: true });

	await waitFor(() => expect(mockedSetIsJumpingToMessage).toHaveBeenCalledWith(true));

	expect(mockedGoToRoom).not.toHaveBeenCalled();
	expect(mockedRoomHistoryManager.getSurroundingChannelMessages).not.toHaveBeenCalled();
});

it('should request surrounding messages only once while the target stays out of the list', async () => {
	const { rerender } = renderJumpHook('room-1', { ...message, rid: 'room-1' });

	await waitFor(() => expect(mockedRoomHistoryManager.getSurroundingChannelMessages).toHaveBeenCalledTimes(1));

	rerender();
	rerender();

	expect(mockedRoomHistoryManager.getSurroundingChannelMessages).toHaveBeenCalledTimes(1);
});

it('should stop jumping when the surrounding messages request fails', async () => {
	mockedRoomHistoryManager.getSurroundingChannelMessages.mockRejectedValue(new Error('too-many-requests'));

	const { rerender } = renderJumpHook('room-1', { ...message, rid: 'room-1' });

	await waitFor(() => expect(mockedSetIsJumpingToMessage).toHaveBeenLastCalledWith(false));

	rerender();

	expect(mockedRoomHistoryManager.getSurroundingChannelMessages).toHaveBeenCalledTimes(1);
});

it('should count the rows above the first message when scrolling to the target', async () => {
	const scrollToIndex = jest.fn();

	renderJumpHook(
		'room-1',
		{ ...message, rid: 'room-1' },
		{
			messageIndexById: new Map([
				['another-msg', 0],
				['msg-1', 1],
			]),
			leadingRows: 1,
			scrollToIndex,
		},
	);

	await waitFor(() => expect(scrollToIndex).toHaveBeenCalledWith(2, { align: 'center' }));
});

it('should scroll to the file group that holds the target', async () => {
	const scrollToIndex = jest.fn();

	renderJumpHook(
		'room-1',
		{ ...message, rid: 'room-1' },
		{
			messageIndexById: new Map([
				['another-msg', 0],
				['group-leader', 1],
				['msg-1', 1],
				['after-group', 2],
			]),
			scrollToIndex,
		},
	);

	await waitFor(() => expect(scrollToIndex).toHaveBeenCalledWith(1, { align: 'center' }));
});

it('should leave a reply to the thread that is already open', async () => {
	renderJumpHook(
		'room-1',
		{ ...message, rid: 'room-1', tmid: 'parent-msg-1' },
		{
			routeParameters: { tab: 'thread', context: 'parent-msg-1' },
		},
	);

	await act(() => new Promise((resolve) => setTimeout(resolve, 50)));

	expect(mockedSetIsJumpingToMessage).not.toHaveBeenCalledWith(true);
	expect(mockedRoomHistoryManager.getSurroundingChannelMessages).not.toHaveBeenCalled();
});

it('should jump to the thread parent when a permalink targets a reply of a thread that is not open', async () => {
	renderJumpHook('room-1', { ...message, rid: 'room-1', tmid: 'parent-msg-1' });

	await waitFor(() =>
		expect(mockedRoomHistoryManager.getSurroundingChannelMessages).toHaveBeenCalledWith({ _id: 'parent-msg-1', rid: 'room-1' }),
	);
});
