import { RoomHistoryManager } from './RoomHistoryManager';
import { sdk } from './SDKClient';
import { getUserPreference } from './getUserPreference';
import { getUserId } from './user';
import { Messages, PublicSettings } from '../stores';

jest.mock('./SDKClient', () => ({
	sdk: {
		rest: {
			get: jest.fn(),
		},
	},
}));

jest.mock('./getUserPreference', () => ({
	getUserPreference: jest.fn(() => false),
}));

jest.mock('./onClientMessageReceived', () => ({
	onClientMessageReceived: jest.fn((message) => message),
}));

jest.mock('./toast', () => ({
	dispatchToastMessage: jest.fn(),
}));

jest.mock('./user', () => ({
	getUserId: jest.fn(() => 'user-id'),
}));

jest.mock('./utils/getConfig', () => ({
	getConfig: jest.fn(() => undefined),
}));

jest.mock('../stores', () => ({
	Messages: {
		state: {
			store: jest.fn(),
			storeMany: jest.fn(),
			findFirst: jest.fn(),
			remove: jest.fn(),
			some: jest.fn(),
		},
	},
	PublicSettings: {
		state: {
			get: jest.fn(),
		},
	},
	Subscriptions: {
		state: {
			find: jest.fn(),
		},
	},
}));

const mockedGet = jest.mocked(sdk.rest.get);
const mockedGetUserId = jest.mocked(getUserId);
const mockedGetSetting = jest.mocked(PublicSettings.state.get);

const createMessage = (rid: string, _id: string) => ({
	_id,
	rid,
	msg: 'hello',
	ts: '2026-01-01T00:00:00.000Z',
	_updatedAt: '2026-01-01T00:00:00.000Z',
	u: { _id: 'user-id', username: 'user' },
});

describe('RoomHistoryManager', () => {
	const originalRandomUUID = globalThis.crypto.randomUUID;

	beforeEach(() => {
		Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: undefined });
		mockedGet.mockImplementation((async (_endpoint: string, { roomId }: { roomId: string }) => ({
			messages: [createMessage(roomId, `${roomId}-message`)],
			cursor: { previous: null },
			unreadNotLoaded: 0,
		})) as never);
	});

	afterEach(() => {
		Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: originalRandomUUID });
		RoomHistoryManager.close('room-a');
		RoomHistoryManager.close('room-b');
		jest.clearAllMocks();
	});

	it('loads history when crypto.randomUUID is unavailable', async () => {
		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();

		expect(mockedGet).toHaveBeenCalledWith('/v1/rooms.history', { roomId: 'room-a', count: 50, showThreadMessages: false });
		expect(Messages.state.storeMany).toHaveBeenCalledWith([expect.objectContaining({ _id: 'room-a-message', rid: 'room-a' })]);
		expect(RoomHistoryManager.isLoading('room-a')).toBe(false);
	});

	it('completes concurrent requests when crypto.randomUUID is unavailable', async () => {
		await expect(Promise.all([RoomHistoryManager.getMore('room-a'), RoomHistoryManager.getMore('room-b')])).resolves.toEqual([
			undefined,
			undefined,
		]);

		expect(mockedGet).toHaveBeenCalledTimes(2);
		expect(Messages.state.storeMany).toHaveBeenCalledWith([expect.objectContaining({ _id: 'room-b-message', rid: 'room-b' })]);
		expect(RoomHistoryManager.isLoading('room-a')).toBe(false);
		expect(RoomHistoryManager.isLoading('room-b')).toBe(false);
	});

	it('does not request history once the session ended', async () => {
		mockedGetUserId.mockReturnValue(undefined);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		await expect(RoomHistoryManager.getSurroundingMessages({ _id: 'message-id', rid: 'room-a' })).resolves.toBeUndefined();

		expect(mockedGet).not.toHaveBeenCalled();
	});

	it('requests history without a user when anonymous read is enabled', async () => {
		mockedGetUserId.mockReturnValue(undefined);
		mockedGetSetting.mockReturnValue({ value: true } as never);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();

		expect(mockedGet).toHaveBeenCalledWith('/v1/rooms.history', { roomId: 'room-a', count: 50, showThreadMessages: false });
	});

	it('emits and receives room-scoped messages via subscribeToRoomMessages and emitRoomMessage', () => {
		const roomACallback = jest.fn();
		const roomBCallback = jest.fn();

		const unsubA = RoomHistoryManager.subscribeToRoomMessages('room-a', roomACallback);
		const unsubB = RoomHistoryManager.subscribeToRoomMessages('room-b', roomBCallback);

		const msgA = { _id: 'msg-a', rid: 'room-a', msg: 'hello' } as any;
		RoomHistoryManager.emitRoomMessage(msgA);

		expect(roomACallback).toHaveBeenCalledWith(msgA);
		expect(roomBCallback).not.toHaveBeenCalled();

		const msgB = { _id: 'msg-b', rid: 'room-b', msg: 'room b message' } as any;
		RoomHistoryManager.emitRoomMessage(msgB);

		expect(roomBCallback).toHaveBeenCalledWith(msgB);
		expect(roomACallback).toHaveBeenCalledTimes(1);

		unsubA();
		RoomHistoryManager.emitRoomMessage({ _id: 'msg-a-2', rid: 'room-a', msg: 'world' } as any);
		expect(roomACallback).toHaveBeenCalledTimes(1);

		unsubB();
		RoomHistoryManager.emitRoomMessage({ _id: 'msg-b-2', rid: 'room-b', msg: 'another room b message' } as any);
		expect(roomBCallback).toHaveBeenCalledTimes(1);
	});
	it.each([true, false])(
		'loads the main feed around a message following the thread messages preference (%s)',
		async (showThreadsInMainChannel) => {
			jest.mocked(getUserPreference).mockReturnValue(showThreadsInMainChannel);

			await RoomHistoryManager.getSurroundingChannelMessages({ _id: 'message-id', rid: 'room-a' });

			expect(mockedGet).toHaveBeenCalledWith(
				'/v1/rooms.history',
				expect.objectContaining({ roomId: 'room-a', aroundId: 'message-id', showThreadMessages: showThreadsInMainChannel }),
			);
		},
	);

	it('emits room-cleared before removing room messages from Messages.state in clear()', () => {
		const events: string[] = [];
		const offCleared = RoomHistoryManager.on('room-cleared', (rid: string) => {
			events.push(`room-cleared:${rid}`);
		});
		(Messages.state.remove as jest.Mock).mockImplementationOnce(() => {
			events.push('messages-remove');
		});

		RoomHistoryManager.clear('room-a');

		expect(events).toEqual(['room-cleared:room-a', 'messages-remove']);
		offCleared();
	});

	it('sets isClosing synchronously only during Messages.state.remove in close() and cleans up on error', () => {
		const onCleared = jest.fn();
		const offCleared = RoomHistoryManager.on('room-cleared', onCleared);
		let closingDuringRemove = false;

		(Messages.state.remove as jest.Mock).mockImplementationOnce(() => {
			closingDuringRemove = RoomHistoryManager.isClosing('room-a');
		});

		RoomHistoryManager.close('room-a');

		expect(closingDuringRemove).toBe(true);
		expect(RoomHistoryManager.isClosing('room-a')).toBe(false);
		expect(onCleared).not.toHaveBeenCalled();

		(Messages.state.remove as jest.Mock).mockImplementationOnce(() => {
			expect(RoomHistoryManager.isClosing('room-a')).toBe(true);
			throw new Error('remove failed');
		});

		expect(() => RoomHistoryManager.close('room-a')).toThrow('remove failed');
		expect(RoomHistoryManager.isClosing('room-a')).toBe(false);

		offCleared();
	});

	it('preserves isClosing across nested/re-entrant close() calls until the outer call completes', () => {
		let innerWasClosing = false;
		let afterInnerWasStillClosing = false;

		(Messages.state.remove as jest.Mock).mockImplementationOnce(() => {
			expect(RoomHistoryManager.isClosing('room-a')).toBe(true);
			RoomHistoryManager.close('room-a');
			innerWasClosing = true;
			afterInnerWasStillClosing = RoomHistoryManager.isClosing('room-a');
		});

		RoomHistoryManager.close('room-a');

		expect(innerWasClosing).toBe(true);
		expect(afterInnerWasStillClosing).toBe(true);
		expect(RoomHistoryManager.isClosing('room-a')).toBe(false);
	});

	it('emits loaded-messages with rid in getMoreNext after cursorNext, hasMoreNext, and room.loaded are updated', async () => {
		RoomHistoryManager.updateRoom('room-a', {
			hasMoreNext: true,
			cursorNext: 'next-cursor-1',
			loaded: 10,
		});

		mockedGet.mockResolvedValueOnce({
			messages: [createMessage('room-a', 'next-msg-1'), createMessage('room-a', 'next-msg-2')],
			cursor: { next: null },
		} as never);

		const loadedEvents: Array<{
			rid: string;
			loaded: number | undefined;
			cursorNext: string | null | undefined;
			hasMoreNext: boolean;
		}> = [];
		const offLoaded = RoomHistoryManager.on('loaded-messages', (rid: string) => {
			const state = RoomHistoryManager.getRoom(rid);
			loadedEvents.push({
				rid,
				loaded: state.loaded,
				cursorNext: state.cursorNext,
				hasMoreNext: state.hasMoreNext,
			});
		});

		await RoomHistoryManager.getMoreNext('room-a');

		expect(loadedEvents).toEqual([
			{
				rid: 'room-a',
				loaded: 12,
				cursorNext: null,
				hasMoreNext: false,
			},
		]);

		offLoaded();
	});

	it('emits loaded-messages with rid only once after recursive empty-visible pagination completes', async () => {
		const hiddenReply = {
			...createMessage('room-a', 'hidden-reply'),
			tmid: 'parent-id',
		};
		const visibleMsg = createMessage('room-a', 'visible-msg');

		mockedGet
			.mockResolvedValueOnce({
				messages: [hiddenReply],
				cursor: { previous: 'cursor-1' },
				unreadNotLoaded: 0,
			} as never)
			.mockResolvedValueOnce({
				messages: [visibleMsg],
				cursor: { previous: null },
				unreadNotLoaded: 0,
			} as never);

		const loadedEvents: Array<{ rid: string; isLoaded: boolean; loaded: number | undefined }> = [];
		const offLoaded = RoomHistoryManager.on('loaded-messages', (rid: string) => {
			loadedEvents.push({
				rid,
				isLoaded: RoomHistoryManager.isLoaded(rid),
				loaded: RoomHistoryManager.getRoom(rid).loaded,
			});
		});

		await RoomHistoryManager.getMore('room-a');

		expect(mockedGet).toHaveBeenCalledTimes(2);
		expect(loadedEvents).toEqual([{ rid: 'room-a', isLoaded: true, loaded: 1 }]);

		offLoaded();
	});

	it('keeps isLoading true while recursive getMore pagination is pending', async () => {
		const hiddenReply = {
			...createMessage('room-a', 'hidden-reply'),
			tmid: 'parent-id',
		};
		const visibleMsg = createMessage('room-a', 'visible-msg');

		let resolveSecondPage!: (value: unknown) => void;
		const secondPageStarted = new Promise<void>((resolve) => {
			mockedGet
				.mockResolvedValueOnce({
					messages: [hiddenReply],
					cursor: { previous: 'cursor-1' },
					unreadNotLoaded: 0,
				} as never)
				.mockImplementationOnce(() => {
					resolve();
					return new Promise((res) => {
						resolveSecondPage = res;
					}) as never;
				});
		});

		const loadingStates: boolean[] = [];
		const offState = RoomHistoryManager.subscribeToRoom('room-a', (state) => {
			loadingStates.push(state.isLoading);
		});

		const pending = RoomHistoryManager.getMore('room-a');
		await secondPageStarted;
		await Promise.resolve();

		expect(RoomHistoryManager.isLoading('room-a')).toBe(true);
		expect(loadingStates.every(Boolean)).toBe(true);

		resolveSecondPage({
			messages: [visibleMsg],
			cursor: { previous: null },
			unreadNotLoaded: 0,
		});
		await pending;

		expect(mockedGet).toHaveBeenCalledTimes(2);
		expect(RoomHistoryManager.isLoading('room-a')).toBe(false);

		offState();
	});

	it('emits loaded-messages with rid in loadSurroundingMessages after room.loaded is updated', async () => {
		(Messages.state.some as jest.Mock).mockReturnValue(false);
		mockedGet.mockResolvedValueOnce({
			messages: [createMessage('room-a', 'msg-1'), createMessage('room-a', 'msg-2')],
			cursor: { previous: null, next: 'next-1' },
		} as never);

		const loadedEvents: Array<{ rid: string; isLoaded: boolean; loaded: number | undefined }> = [];
		const offLoaded = RoomHistoryManager.on('loaded-messages', (rid: string) => {
			loadedEvents.push({
				rid,
				isLoaded: RoomHistoryManager.isLoaded(rid),
				loaded: RoomHistoryManager.getRoom(rid).loaded,
			});
		});

		await RoomHistoryManager.getSurroundingMessages({ _id: 'msg-1', rid: 'room-a' });

		expect(loadedEvents).toEqual([{ rid: 'room-a', isLoaded: true, loaded: 2 }]);

		offLoaded();
	});
});
