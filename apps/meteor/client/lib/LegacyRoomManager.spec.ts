import { clientCallbacks } from '@rocket.chat/ui-client';

import { LegacyRoomManager } from './LegacyRoomManager';
import { RoomHistoryManager, upsertMessage } from './RoomHistoryManager';
import { RoomManager } from './RoomManager';
import { sdk } from './SDKClient';

const mockRoom = { _id: 'room-id', name: 'general' };

jest.mock('../stores', () => ({ Messages: { state: { find: () => undefined } }, Subscriptions: { state: { find: () => undefined } } }));
jest.mock('./RoomHistoryManager', () => ({ RoomHistoryManager: { close: jest.fn() }, upsertMessage: jest.fn() }));
jest.mock('./RoomManager', () => ({ RoomManager: { close: jest.fn() } }));
jest.mock('./SDKClient', () => ({ sdk: { stream: jest.fn(() => ({ stop: () => undefined, ready: async () => undefined })) } }));
jest.mock('./utils/fireGlobalEvent', () => ({ fireGlobalEvent: jest.fn() }));
jest.mock('./rooms/roomCoordinator', () => ({ roomCoordinator: { getRoomDirectives: () => ({ findRoom: () => mockRoom }) } }));

describe('closeByRid', () => {
	beforeEach(() => {
		LegacyRoomManager.closeAllRooms();
		jest.clearAllMocks();
	});

	it.each([
		['a channel, opened by its name', 'cgeneral'],
		['a direct message, opened by its id', 'droom-id'],
	])('closes %s', (_, typeName) => {
		LegacyRoomManager.open({ typeName, rid: 'room-id' });

		LegacyRoomManager.closeByRid('room-id');

		expect(LegacyRoomManager.getOpenedRoomByRid('room-id')).toBeUndefined();
		expect(RoomManager.close).toHaveBeenCalledWith('room-id');
		expect(RoomHistoryManager.close).toHaveBeenCalledWith('room-id');
	});

	it('keeps the other rooms open', () => {
		LegacyRoomManager.open({ typeName: 'cgeneral', rid: 'room-id' });
		LegacyRoomManager.open({ typeName: 'cother', rid: 'other-id' });

		LegacyRoomManager.closeByRid('room-id');

		expect(LegacyRoomManager.getOpenedRoomByRid('other-id')).toBeDefined();
		expect(RoomManager.close).toHaveBeenCalledTimes(1);
	});
});

describe('a message delivered to an open room', () => {
	const deliver = async (whileProcessing: () => void) => {
		const run = jest.spyOn(clientCallbacks, 'run').mockResolvedValue(undefined);
		LegacyRoomManager.open({ typeName: 'cgeneral', rid: 'room-id' });
		const [, , onMessage] = jest.mocked(sdk.stream).mock.calls.find(([name]) => name === 'room-messages') as unknown as [
			string,
			unknown,
			(msg: unknown) => Promise<void>,
		];
		let shouldStore: (() => boolean) | undefined;
		jest.mocked(upsertMessage).mockImplementationOnce(async (options) => {
			whileProcessing();
			shouldStore = options.shouldStore;
		});
		await onMessage({ _id: 'message-id', rid: 'room-id' });
		return { run, stored: shouldStore?.() };
	};

	beforeEach(() => {
		LegacyRoomManager.closeAllRooms();
		jest.clearAllMocks();
	});

	it('is stored and announced', async () => {
		const { run, stored } = await deliver(() => undefined);

		expect(stored).toBe(true);
		expect(run).toHaveBeenCalledWith('streamNewMessage', expect.anything());
	});

	it('is dropped when the room is closed while it is processed, even if it is open again', async () => {
		const { run, stored } = await deliver(() => {
			LegacyRoomManager.closeByRid('room-id');
			LegacyRoomManager.open({ typeName: 'cgeneral', rid: 'room-id' });
		});

		expect(stored).toBe(false);
		expect(run).not.toHaveBeenCalled();
	});
});
