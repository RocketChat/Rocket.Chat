import { Messages, PublicSettings } from '../stores';
import { getUserPreference } from './getUserPreference';
import { onClientMessageReceived } from './onClientMessageReceived';
import { RoomHistoryManager } from './RoomHistoryManager';
import { sdk } from './SDKClient';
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
			has: jest.fn(() => false),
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

	it('loads one more page, and only one, when it ends between a media group and its main message', async () => {
		mockedGet.mockImplementation((async (_endpoint: string, { roomId }: { roomId: string }) => ({
			messages: [{ ...createMessage(roomId, 'file'), mediaGroupId: 'main' }],
			cursor: { previous: 'older' },
			unreadNotLoaded: 0,
		})) as never);

		await RoomHistoryManager.getMore('room-a');

		expect(mockedGet).toHaveBeenCalledTimes(2);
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
});
