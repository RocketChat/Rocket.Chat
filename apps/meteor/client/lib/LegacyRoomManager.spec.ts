import { LegacyRoomManager } from './LegacyRoomManager';
import { RoomHistoryManager } from './RoomHistoryManager';
import { RoomManager } from './RoomManager';

jest.mock('../stores', () => ({ Messages: { state: {} }, Subscriptions: { state: {} } }));
jest.mock('./RoomHistoryManager', () => ({ RoomHistoryManager: { close: jest.fn() }, upsertMessage: jest.fn() }));
jest.mock('./RoomManager', () => ({ RoomManager: { close: jest.fn() } }));
jest.mock('./SDKClient', () => ({ sdk: { stream: jest.fn() } }));
jest.mock('./utils/fireGlobalEvent', () => ({ fireGlobalEvent: jest.fn() }));
jest.mock('./rooms/roomCoordinator', () => ({ roomCoordinator: { getRoomDirectives: () => ({ findRoom: () => undefined }) } }));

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
