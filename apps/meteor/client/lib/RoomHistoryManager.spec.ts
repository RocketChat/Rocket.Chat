import { Messages, PublicSettings, Rooms, Users } from '../stores';
import { getUserPreference } from './getUserPreference';
import { onClientMessageReceived } from './onClientMessageReceived';
import { RoomHistoryManager } from './RoomHistoryManager';
import { sdk } from './SDKClient';
import { dispatchToastMessage } from './toast';
import { getUserId } from './user';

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
	Permissions: {
		state: {
			records: new Map(),
		},
	},
	PublicSettings: {
		state: {
			get: jest.fn(),
		},
	},
	Roles: {
		state: {
			records: new Map(),
		},
	},
	Rooms: {
		state: {
			get: jest.fn(),
		},
	},
	Subscriptions: {
		state: {
			find: jest.fn(),
		},
	},
	Users: {
		state: {
			get: jest.fn(),
		},
	},
}));

const mockedGet = jest.mocked(sdk.rest.get);
const mockedGetUserId = jest.mocked(getUserId);
const mockedGetSetting = jest.mocked(PublicSettings.state.get);
const mockedGetRoom = jest.mocked(Rooms.state.get);
const mockedGetUser = jest.mocked(Users.state.get);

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

	it('does not store the messages of a room closed while they were processed', async () => {
		jest.mocked(onClientMessageReceived).mockImplementationOnce(async (message) => {
			RoomHistoryManager.close('room-a');
			return message;
		});

		await RoomHistoryManager.getMore('room-a');

		expect(Messages.state.storeMany).not.toHaveBeenCalled();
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

	it('dispatches an error toast, blocks repeated requests after a permanent error, and unqueues concurrent rooms', async () => {
		const forbiddenError = { success: false, error: 'You are not allowed to do this', errorType: 'error-forbidden' };
		mockedGet.mockRejectedValueOnce(forbiddenError);

		await expect(Promise.all([RoomHistoryManager.getMore('room-a'), RoomHistoryManager.getMore('room-b')])).resolves.toEqual([
			undefined,
			undefined,
		]);

		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: forbiddenError });
		expect(RoomHistoryManager.isLoading('room-a')).toBe(false);
		expect(RoomHistoryManager.isLoading('room-b')).toBe(false);
		expect(mockedGet).toHaveBeenCalledTimes(2);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(2);

		RoomHistoryManager.clear('room-a');
		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(3);
	});

	it('allows retrying the same cursor page after a transient getMore failure', async () => {
		mockedGet.mockResolvedValueOnce({
			messages: [createMessage('room-a', 'page-1-message')],
			cursor: { previous: 'cursor-prev-1', next: null },
			unreadNotLoaded: 0,
		} as never);

		await RoomHistoryManager.getMore('room-a');
		expect(RoomHistoryManager.hasMore('room-a')).toBe(true);

		const transientError = new TypeError('Failed to fetch');
		mockedGet.mockRejectedValueOnce(transientError);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();

		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: transientError });
		expect(RoomHistoryManager.hasMore('room-a')).toBe(true);
		expect(RoomHistoryManager.isLoading('room-a')).toBe(false);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();

		expect(mockedGet).toHaveBeenNthCalledWith(2, '/v1/rooms.history', {
			roomId: 'room-a',
			previous: 'cursor-prev-1',
			count: 50,
			showThreadMessages: false,
		});
		expect(mockedGet).toHaveBeenNthCalledWith(3, '/v1/rooms.history', {
			roomId: 'room-a',
			previous: 'cursor-prev-1',
			count: 50,
			showThreadMessages: false,
		});
	});

	it('preserves hasMoreNext on getMoreNext failure, allows retry on transient error, and stops on permanent error', async () => {
		RoomHistoryManager.updateRoom('room-a', { hasMoreNext: true, cursorNext: 'cursor-next-1' });

		const transientError = { success: false, error: 'Too many requests' };
		mockedGet.mockRejectedValueOnce(transientError);

		await expect(RoomHistoryManager.getMoreNext('room-a')).resolves.toBeUndefined();

		expect(dispatchToastMessage).toHaveBeenCalledWith({ type: 'error', message: transientError });
		expect(RoomHistoryManager.hasMoreNext('room-a')).toBe(true);
		expect(RoomHistoryManager.isLoading('room-a')).toBe(false);

		const forbiddenError = { error: 'error-not-allowed', message: 'Not allowed' };
		mockedGet.mockRejectedValueOnce(forbiddenError);

		await expect(RoomHistoryManager.getMoreNext('room-a')).resolves.toBeUndefined();

		expect(RoomHistoryManager.hasMoreNext('room-a')).toBe(true);
		expect(mockedGet).toHaveBeenCalledTimes(2);

		await expect(RoomHistoryManager.getMoreNext('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(2);
	});

	it.each([
		['404 not found body', { success: false, error: 'Resource not found' }, false],
		['401 session rejected body', { status: 'error', message: 'You must be logged in to do this.' }, false],
		['500 internal server error body', { success: false, error: 'Internal server error' }, true],
		['503 service unavailable body', { success: false, error: 'Service Unavailable' }, true],
		['429 rate limit body', { success: false, error: 'Error, too many requests. Please slow down.' }, true],
	])('classifies %s correctly for retryability (shouldRetry=%s)', async (_label, error, shouldRetry) => {
		mockedGet.mockRejectedValueOnce(error);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(1);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(shouldRetry ? 2 : 1);
	});

	it('invalidates cached 403 refusals for both getMore and getMoreNext when user roles change', async () => {
		mockedGetUserId.mockReturnValue('user-id');
		mockedGetUser.mockReturnValue({ _id: 'user-id', roles: [] } as never);
		RoomHistoryManager.updateRoom('room-a', { hasMore: true, hasMoreNext: true, cursorNext: 'cursor-next-1' });

		const forbiddenError = { success: false, error: 'You are not allowed to do this', errorType: 'error-forbidden' };
		mockedGet.mockRejectedValueOnce(forbiddenError);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(1);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		await expect(RoomHistoryManager.getMoreNext('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(1);

		mockedGetUser.mockReturnValue({ _id: 'user-id', roles: ['user'] } as never);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(2);

		await expect(RoomHistoryManager.getMoreNext('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(3);
	});

	it('invalidates cached 403 refusals when room ABAC state changes', async () => {
		mockedGetUserId.mockReturnValue('user-id');
		mockedGetRoom.mockReturnValue({ _id: 'room-a', t: 'p', abacAttributes: [{ key: 'dept', values: ['eng'] }] } as never);
		mockedGetSetting.mockImplementation(((key: string) => (key === 'ABAC_Enabled' ? { value: true } : undefined)) as never);
		RoomHistoryManager.updateRoom('room-a', { hasMore: true, hasMoreNext: true, cursorNext: 'cursor-next-1' });

		const forbiddenError = { success: false, error: 'You are not allowed to do this', errorType: 'error-forbidden' };
		mockedGet.mockRejectedValueOnce(forbiddenError);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(1);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(1);

		mockedGetRoom.mockReturnValue({ _id: 'room-a', t: 'p', abacAttributes: [] } as never);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		expect(mockedGet).toHaveBeenCalledTimes(2);
	});

	it('allows bounded revalidation after permanent refusal cooldown expires', async () => {
		const nowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_000);
		try {
			const forbiddenError = { success: false, error: 'You are not allowed to do this', errorType: 'error-forbidden' };
			mockedGet.mockRejectedValueOnce(forbiddenError);

			await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
			expect(mockedGet).toHaveBeenCalledTimes(1);

			nowSpy.mockReturnValue(10_000);
			await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
			expect(mockedGet).toHaveBeenCalledTimes(1);

			nowSpy.mockReturnValue(35_000);
			await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
			expect(mockedGet).toHaveBeenCalledTimes(2);
		} finally {
			nowSpy.mockRestore();
		}
	});

	it('deduplicates repeated error toasts for the same failed room and page until recovery', async () => {
		const transientError = new TypeError('Failed to fetch');
		mockedGet.mockRejectedValueOnce(transientError).mockRejectedValueOnce(transientError);

		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();
		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();

		expect(mockedGet).toHaveBeenCalledTimes(2);
		expect(dispatchToastMessage).toHaveBeenCalledTimes(1);

		mockedGet.mockResolvedValueOnce({
			messages: [createMessage('room-a', 'page-1-message')],
			cursor: { previous: 'cursor-prev-1', next: null },
			unreadNotLoaded: 0,
		} as never);
		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();

		mockedGet.mockRejectedValueOnce(transientError);
		await expect(RoomHistoryManager.getMore('room-a')).resolves.toBeUndefined();

		expect(dispatchToastMessage).toHaveBeenCalledTimes(2);
	});
});
