import type { IMessage, ISubscription } from '@rocket.chat/core-typings';

import { Messages } from '../../stores';
import { LegacyRoomManager } from '../LegacyRoomManager';
import { RoomHistoryManager } from '../RoomHistoryManager';
import { sdk } from '../SDKClient';
import { ReadStateManager } from './readStateManager';

jest.mock('../SDKClient', () => ({
	sdk: { rest: { post: jest.fn(() => Promise.resolve()) } },
}));

jest.mock('../RoomHistoryManager', () => ({
	RoomHistoryManager: {
		getRoom: jest.fn(() => ({ unreadNotLoaded: 0 })),
		updateRoom: jest.fn(),
		on: jest.fn(),
		subscribeToRoom: jest.fn(),
		subscribeToRoomMessages: jest.fn(),
		isClosing: jest.fn(() => false),
	},
}));

jest.mock('../LegacyRoomManager', () => ({
	LegacyRoomManager: { setPropertyByRid: jest.fn() },
}));

jest.mock('../../stores', () => {
	const { Messages } = jest.requireActual('../../stores/Messages');
	return { Messages };
});

jest.mock('../user', () => ({
	getUserId: () => 'user-id',
}));

const defaultUnreadMessage: IMessage = {
	_id: 'first-unread',
	rid: 'room-id',
	ts: new Date('2026-01-02T00:00:00.000Z'),
	msg: 'default unread message',
	u: { _id: 'other-user', username: 'other.user' },
	_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
};

const createManager = () => {
	const manager = new ReadStateManager('room-id');
	manager.updateSubscription({
		rid: 'room-id',
		unread: 3,
		alert: true,
		ls: new Date('2026-01-01T00:00:00.000Z'),
	} as ISubscription);
	return manager;
};

const initialFindFirst = Messages.state.findFirst;

let cleanups: (() => void)[] = [];

const registerCleanup = (cleanup: () => void): (() => void) => {
	let executed = false;
	const safeCleanup = () => {
		if (executed) {
			return;
		}
		executed = true;
		cleanup();
	};
	cleanups.push(safeCleanup);
	return safeCleanup;
};

beforeEach(() => {
	jest.clearAllMocks();
	(RoomHistoryManager.on as jest.Mock).mockReset().mockImplementation(() => jest.fn());
	(RoomHistoryManager.subscribeToRoom as jest.Mock).mockReset().mockImplementation(() => jest.fn());
	(RoomHistoryManager.subscribeToRoomMessages as jest.Mock).mockReset().mockImplementation(() => jest.fn());
	(RoomHistoryManager.isClosing as jest.Mock).mockReset().mockReturnValue(false);
	(RoomHistoryManager.getRoom as jest.Mock).mockReset().mockReturnValue({ unreadNotLoaded: 0 });
	(RoomHistoryManager.updateRoom as jest.Mock).mockReset();
	(LegacyRoomManager.setPropertyByRid as jest.Mock).mockReset();
	(sdk.rest.post as jest.Mock).mockReset().mockResolvedValue(undefined);
	jest.spyOn(document, 'hasFocus').mockReturnValue(true);
});

afterEach(() => {
	cleanups.forEach((cleanup) => {
		try {
			cleanup();
		} catch {
			// ignore cleanup error
		}
	});
	cleanups = [];
	Messages.state.replaceAll([]);
	Messages.useStore.setState({ findFirst: initialFindFirst });
	jest.restoreAllMocks();
});

describe('ReadStateManager.attemptMarkAsRead', () => {
	beforeEach(() => {
		Messages.state.replaceAll([defaultUnreadMessage]);
	});

	it('should not mark as read while the unread mark is out of view', () => {
		const manager = createManager();
		manager.setIsUnreadMarkVisibleCallback(() => false);

		manager.attemptMarkAsRead();

		expect(sdk.rest.post).not.toHaveBeenCalled();
	});

	it('should mark as read once the unread mark is visible', () => {
		const manager = createManager();
		manager.setIsUnreadMarkVisibleCallback(() => true);

		manager.attemptMarkAsRead();

		expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });
	});

	it('should mark as read when the user reached the latest message, even with the unread mark out of view', () => {
		const manager = createManager();
		manager.setIsUnreadMarkVisibleCallback(() => false);
		manager.setHasUserReachedLatestMessageCallback(() => true);

		manager.attemptMarkAsRead();

		expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });
	});

	it('should mark as read when the user reached the latest message, even with unread messages not loaded', () => {
		(RoomHistoryManager.getRoom as jest.Mock).mockReturnValue({ unreadNotLoaded: 10 });
		const manager = createManager();
		manager.setHasUserReachedLatestMessageCallback(() => true);

		manager.attemptMarkAsRead();

		expect(sdk.rest.post).toHaveBeenCalled();
	});

	it('should not mark as read without window focus', () => {
		(document.hasFocus as jest.Mock).mockReturnValue(false);
		const manager = createManager();
		manager.setHasUserReachedLatestMessageCallback(() => true);

		manager.attemptMarkAsRead();

		expect(sdk.rest.post).not.toHaveBeenCalled();
	});
});

describe('ReadStateManager.subscribeToMessages', () => {
	it('subscribes to room-cleared, loaded-messages, room state, and room-specific message stream', () => {
		const offCleared = jest.fn();
		const offLoaded = jest.fn();
		const offRoomState = jest.fn();
		const offRoom = jest.fn();
		(RoomHistoryManager.on as jest.Mock).mockImplementation((event: string) => {
			if (event === 'room-cleared') {
				return offCleared;
			}
			if (event === 'loaded-messages') {
				return offLoaded;
			}
			return jest.fn();
		});
		(RoomHistoryManager.subscribeToRoom as jest.Mock).mockReturnValue(offRoomState);
		(RoomHistoryManager.subscribeToRoomMessages as jest.Mock).mockReturnValue(offRoom);

		const manager = new ReadStateManager('room-id');
		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		expect(RoomHistoryManager.on).toHaveBeenCalledWith('room-cleared', expect.any(Function));
		expect(RoomHistoryManager.on).toHaveBeenCalledWith('loaded-messages', expect.any(Function));
		expect(RoomHistoryManager.subscribeToRoom).toHaveBeenCalledWith('room-id', expect.any(Function));
		expect(RoomHistoryManager.subscribeToRoomMessages).toHaveBeenCalledWith('room-id', expect.any(Function));

		unsubscribe();
		expect(offCleared).toHaveBeenCalledTimes(1);
		expect(offLoaded).toHaveBeenCalledTimes(1);
		expect(offRoomState).toHaveBeenCalledTimes(1);
		expect(offRoom).toHaveBeenCalledTimes(1);
	});

	it('updates firstUnreadRecordId when a real-time message arrives after subscription unread arrived first (race condition)', () => {
		let roomMessageCallback: ((msg: IMessage) => void) | undefined;

		(RoomHistoryManager.subscribeToRoomMessages as jest.Mock).mockImplementation((rid: string, cb: (msg: IMessage) => void) => {
			if (rid === 'room-id') {
				roomMessageCallback = cb;
			}
			return jest.fn();
		});

		Messages.state.replaceAll([]);

		const manager = new ReadStateManager('room-id');
		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		const realtimeMessage: IMessage = {
			_id: 'realtime-msg-id',
			rid: 'room-id',
			ts: new Date('2026-01-02T00:00:00.000Z'),
			msg: 'Realtime incoming message',
			u: {
				_id: 'other-user',
				username: 'other.user',
			},
			_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
		};

		Messages.state.store(realtimeMessage);

		expect(roomMessageCallback).toBeDefined();
		roomMessageCallback?.(realtimeMessage);

		expect(manager.getFirstUnreadRecordId()).toBe('realtime-msg-id');

		unsubscribe();
	});

	it('ignores own messages in real-time message callback without recalculating', () => {
		let roomMessageCallback: ((msg: IMessage) => void) | undefined;

		(RoomHistoryManager.subscribeToRoomMessages as jest.Mock).mockImplementation((_rid: string, cb: (msg: IMessage) => void) => {
			roomMessageCallback = cb;
			return jest.fn();
		});

		const findFirstSpy = jest.spyOn(Messages.state, 'findFirst');
		const restoreSpy = registerCleanup(() => {
			findFirstSpy.mockRestore();
			Messages.useStore.setState({ findFirst: initialFindFirst });
		});

		const manager = new ReadStateManager('room-id');

		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		findFirstSpy.mockClear();

		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		expect(roomMessageCallback).toBeDefined();
		roomMessageCallback?.({
			_id: 'own-msg-id',
			rid: 'room-id',
			ts: new Date('2026-01-02T00:00:00.000Z'),
			msg: 'Own message',
			u: { _id: 'user-id', username: 'user' },
			_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
		});

		expect(findFirstSpy).not.toHaveBeenCalled();

		unsubscribe();
		restoreSpy();
	});

	it('preserves the existing first unread marker when a real-time message arrives while the window is focused', () => {
		let roomMessageCallback: ((msg: IMessage) => void) | undefined;

		(RoomHistoryManager.subscribeToRoomMessages as jest.Mock).mockImplementation((_rid: string, cb: (msg: IMessage) => void) => {
			roomMessageCallback = cb;
			return jest.fn();
		});

		const firstUnreadMessage: IMessage = {
			_id: 'first-unread',
			rid: 'room-id',
			ts: new Date('2026-01-02T00:00:00.000Z'),
			msg: 'First unread message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
		};

		Messages.state.replaceAll([firstUnreadMessage]);

		const manager = new ReadStateManager('room-id');

		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBe('first-unread');

		const findFirstSpy = jest.spyOn(Messages.state, 'findFirst');
		const restoreSpy = registerCleanup(() => {
			findFirstSpy.mockRestore();
			Messages.useStore.setState({ findFirst: initialFindFirst });
		});
		findFirstSpy.mockClear();

		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		const realtimeMessage: IMessage = {
			_id: 'realtime-msg-id',
			rid: 'room-id',
			ts: new Date('2026-01-03T00:00:00.000Z'),
			msg: 'Another incoming message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-03T00:00:00.000Z'),
		};

		Messages.state.store(realtimeMessage);
		findFirstSpy.mockClear();

		expect(roomMessageCallback).toBeDefined();
		roomMessageCallback?.(realtimeMessage);

		expect(manager.getFirstUnreadRecordId()).toBe('first-unread');
		expect(findFirstSpy).not.toHaveBeenCalled();

		unsubscribe();
		restoreSpy();
	});

	it('updates the first unread marker after historical messages are loaded', () => {
		let loadedMessagesCallback: (() => void) | undefined;

		(RoomHistoryManager.on as jest.Mock).mockImplementation((event: string, cb: () => void) => {
			if (event === 'loaded-messages') {
				loadedMessagesCallback = cb;
			}
			return jest.fn();
		});

		Messages.state.replaceAll([]);

		const manager = new ReadStateManager('room-id');
		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		const historyMessage: IMessage = {
			_id: 'history-msg-id',
			rid: 'room-id',
			ts: new Date('2026-01-02T00:00:00.000Z'),
			msg: 'Historical message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
		};

		Messages.state.store(historyMessage);
		loadedMessagesCallback?.();

		expect(manager.getFirstUnreadRecordId()).toBe('history-msg-id');

		unsubscribe();
	});

	it('does not emit unread-state-change when the first unread record ID remains stable', () => {
		(document.hasFocus as jest.Mock).mockReturnValue(false);

		const stableMessage: IMessage = {
			_id: 'stable-id',
			rid: 'room-id',
			ts: new Date('2026-01-02T00:00:00.000Z'),
			msg: 'Stable message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
		};

		Messages.state.replaceAll([stableMessage]);

		const manager = new ReadStateManager('room-id');
		const listener = jest.fn();
		const unsubListener = registerCleanup(manager.onUnreadStateChange(listener));

		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBe('stable-id');
		expect(listener).toHaveBeenCalledTimes(1);
		expect(listener).toHaveBeenCalledWith('stable-id');

		listener.mockClear();

		manager.updateSubscription({
			rid: 'room-id',
			unread: 2,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBe('stable-id');
		expect(listener).not.toHaveBeenCalled();

		unsubListener();
	});

	it('updates firstUnreadRecordId when the first unread message is deleted', () => {
		const msg1: IMessage = {
			_id: 'msg-1',
			rid: 'room-id',
			ts: new Date('2026-01-02T00:00:00.000Z'),
			msg: 'First unread message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
		};
		const msg2: IMessage = {
			_id: 'msg-2',
			rid: 'room-id',
			ts: new Date('2026-01-03T00:00:00.000Z'),
			msg: 'Second unread message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-03T00:00:00.000Z'),
		};
		const unrelatedRoomMsg: IMessage = {
			_id: 'msg-other-room',
			rid: 'other-room-id',
			ts: new Date('2026-01-02T12:00:00.000Z'),
			msg: 'Unrelated room message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-02T12:00:00.000Z'),
		};

		Messages.state.replaceAll([msg1, msg2, unrelatedRoomMsg]);

		const manager = new ReadStateManager('room-id');
		const listener = jest.fn();
		const unsubListener = registerCleanup(manager.onUnreadStateChange(listener));

		manager.updateSubscription({
			rid: 'room-id',
			unread: 2,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBe('msg-1');
		expect(listener).toHaveBeenCalledWith('msg-1');
		listener.mockClear();

		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		// Deleting an unrelated message in another room does not affect the marker
		Messages.state.delete('msg-other-room');
		expect(manager.getFirstUnreadRecordId()).toBe('msg-1');
		expect(listener).not.toHaveBeenCalled();

		// Deleting the first unread message updates marker to the second unread message
		Messages.state.delete('msg-1');
		expect(manager.getFirstUnreadRecordId()).toBe('msg-2');
		expect(listener).toHaveBeenCalledWith('msg-2');
		listener.mockClear();

		// Deleting the remaining unread message clears the marker
		Messages.state.delete('msg-2');
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();
		expect(listener).toHaveBeenCalledWith(undefined);

		unsubscribe();
		unsubListener();
	});

	it('does not recalculate when a message other than the first unread message is deleted', () => {
		const msg1: IMessage = {
			_id: 'msg-1',
			rid: 'room-id',
			ts: new Date('2026-01-02T00:00:00.000Z'),
			msg: 'First unread message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
		};
		const msg2: IMessage = {
			_id: 'msg-2',
			rid: 'room-id',
			ts: new Date('2026-01-03T00:00:00.000Z'),
			msg: 'Second unread message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-03T00:00:00.000Z'),
		};
		const unrelatedRoomMsg: IMessage = {
			_id: 'msg-other-room',
			rid: 'other-room-id',
			ts: new Date('2026-01-02T12:00:00.000Z'),
			msg: 'Unrelated room message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-02T12:00:00.000Z'),
		};

		Messages.state.replaceAll([msg1, msg2, unrelatedRoomMsg]);

		const manager = new ReadStateManager('room-id');
		manager.updateSubscription({
			rid: 'room-id',
			unread: 2,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

		const findFirstSpy = jest.spyOn(Messages.state, 'findFirst');
		const restoreSpy = registerCleanup(() => {
			findFirstSpy.mockRestore();
			Messages.useStore.setState({ findFirst: initialFindFirst });
		});
		findFirstSpy.mockClear();

		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		// Deleting unrelated message from another room does not call findFirst
		Messages.state.delete('msg-other-room');
		expect(findFirstSpy).not.toHaveBeenCalled();

		// Deleting a later message in the same room does not call findFirst
		Messages.state.delete('msg-2');
		expect(findFirstSpy).not.toHaveBeenCalled();
		expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

		unsubscribe();
		restoreSpy();
	});

	it('stops listening to store deletions after unsubscribe', () => {
		const msg1: IMessage = {
			_id: 'msg-1',
			rid: 'room-id',
			ts: new Date('2026-01-02T00:00:00.000Z'),
			msg: 'First unread message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-02T00:00:00.000Z'),
		};
		const msg2: IMessage = {
			_id: 'msg-2',
			rid: 'room-id',
			ts: new Date('2026-01-03T00:00:00.000Z'),
			msg: 'Second unread message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-03T00:00:00.000Z'),
		};

		Messages.state.replaceAll([msg1, msg2]);

		const manager = new ReadStateManager('room-id');
		manager.updateSubscription({
			rid: 'room-id',
			unread: 2,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

		const unsubscribe = registerCleanup(manager.subscribeToMessages());
		unsubscribe();

		Messages.state.delete('msg-1');
		expect(manager.getFirstUnreadRecordId()).toBe('msg-1');
	});
	it('recalculates firstUnreadRecordId when a real-time message arrives while focused if the marker message was deleted', () => {
		let roomMessageCallback: ((msg: IMessage) => void) | undefined;

		const hasFocusSpy = jest.spyOn(document, 'hasFocus').mockReturnValue(true);
		const restoreHasFocusSpy = registerCleanup(() => hasFocusSpy.mockRestore());
		(RoomHistoryManager.subscribeToRoomMessages as jest.Mock).mockImplementation((_rid: string, cb: (msg: IMessage) => void) => {
			roomMessageCallback = cb;
			return jest.fn();
		});

		const manager = new ReadStateManager('room-id');

		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);

		// Simulate a stale marker whose message has already been deleted.
		(manager as any).firstUnreadRecordId = 'stale-deleted-id';

		const realtimeMessage: IMessage = {
			_id: 'realtime-msg-id',
			rid: 'room-id',
			ts: new Date('2026-01-03T00:00:00.000Z'),
			msg: 'New incoming message',
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date('2026-01-03T00:00:00.000Z'),
		};

		// Exercise realtime callback repair for a stale marker.
		Messages.state.store(realtimeMessage);

		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		expect(document.hasFocus()).toBe(true);
		expect(manager.getFirstUnreadRecordId()).toBe('stale-deleted-id');

		expect(roomMessageCallback).toBeDefined();
		roomMessageCallback?.(realtimeMessage);

		// The real-time callback must repair the stale marker,
		// even while the window is focused.
		expect(manager.getFirstUnreadRecordId()).toBe('realtime-msg-id');

		unsubscribe();
		restoreHasFocusSpy();
	});

	describe('cache reset and reload lifecycle', () => {
		const setupHistoryCallbacks = () => {
			let roomClearedCallback: ((rid: string) => void) | undefined;
			let loadedMessagesCallback: ((rid?: string) => void) | undefined;
			let roomStateCallback: ((state: { isLoading: boolean }) => void) | undefined;
			let roomMessageCallback: ((msg: IMessage) => void) | undefined;

			(RoomHistoryManager.on as jest.Mock).mockImplementation((event: string, cb: (...args: any[]) => void) => {
				if (event === 'room-cleared') {
					roomClearedCallback = cb;
				}
				if (event === 'loaded-messages') {
					loadedMessagesCallback = cb;
				}
				return jest.fn();
			});
			(RoomHistoryManager.subscribeToRoom as jest.Mock).mockImplementation((_rid: string, cb: (state: { isLoading: boolean }) => void) => {
				roomStateCallback = cb;
				return jest.fn();
			});
			(RoomHistoryManager.subscribeToRoomMessages as jest.Mock).mockImplementation((_rid: string, cb: (msg: IMessage) => void) => {
				roomMessageCallback = cb;
				return jest.fn();
			});

			return {
				emitRoomCleared: (rid: string) => roomClearedCallback?.(rid),
				emitLoadedMessages: (rid?: string) => loadedMessagesCallback?.(rid),
				emitRoomState: (isLoading: boolean) => roomStateCallback?.({ isLoading }),
				emitRoomMessage: (msg: IMessage) => roomMessageCallback?.(msg),
			};
		};

		const makeMsg = (id: string, tsIso: string, rid = 'room-id'): IMessage => ({
			_id: id,
			rid,
			ts: new Date(tsIso),
			msg: `message ${id}`,
			u: { _id: 'other-user', username: 'other.user' },
			_updatedAt: new Date(tsIso),
		});

		it('preserves marker across cache reset and unrelated updates, ignores other-room loaded-messages, and recalculates on same-room loaded-messages', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			Messages.state.replaceAll([msg1]);

			const manager = createManager();
			const unsubscribe = registerCleanup(manager.subscribeToMessages());

			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Cache reset starts (clear emits room-cleared before removing messages)
			hooks.emitRoomCleared('room-id');
			Messages.state.remove((record) => record.rid === 'room-id');

			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Unrelated room store update during reload must not clear the marker
			Messages.state.store(makeMsg('other-msg', '2026-01-02T01:00:00.000Z', 'other-room-id'));
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Subscription update and realtime message while awaiting reload must not recalculate against empty store
			manager.updateSubscription({
				rid: 'room-id',
				unread: 2,
				alert: true,
				ls: new Date('2026-01-01T00:00:00.000Z'),
			} as ISubscription);
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			hooks.emitRoomMessage(makeMsg('new-msg-during-reload', '2026-01-03T00:00:00.000Z'));
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Another room finishing load must not end this room's reload
			hooks.emitLoadedMessages('other-room-id');
			Messages.state.store(makeMsg('other-msg-2', '2026-01-02T02:00:00.000Z', 'other-room-id'));
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Same room finishes loading -> marker recalculates from reloaded messages
			const reloadedFirstUnread = makeMsg('reloaded-unread', '2026-01-02T12:00:00.000Z');
			Messages.state.store(reloadedFirstUnread);
			hooks.emitLoadedMessages('room-id');

			expect(manager.getFirstUnreadRecordId()).toBe('reloaded-unread');

			unsubscribe();
		});

		it('does not call markAsRead in attemptMarkAsRead while awaiting reload, even when firstUnreadRecordId is undefined', () => {
			const hooks = setupHistoryCallbacks();
			Messages.state.replaceAll([]);

			const manager = createManager();
			const unsubscribe = registerCleanup(manager.subscribeToMessages());

			expect(manager.getFirstUnreadRecordId()).toBeUndefined();

			hooks.emitRoomCleared('room-id');
			manager.attemptMarkAsRead();

			expect(sdk.rest.post).not.toHaveBeenCalled();

			// Once reload completes with loaded-messages, normal attemptMarkAsRead behavior resumes
			hooks.emitLoadedMessages('room-id');
			manager.attemptMarkAsRead();

			expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });

			unsubscribe();
		});

		it('ignores clear() immediate isLoading:false and recovers when an active reload fails (isLoading true -> false without loaded-messages)', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			const msg2 = makeMsg('msg-2', '2026-01-03T00:00:00.000Z');
			Messages.state.replaceAll([msg1]);

			const manager = createManager();
			const unsubscribe = registerCleanup(manager.subscribeToMessages());

			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// clear() emits room-cleared, removes messages, then emits isLoading: false before getMore starts
			hooks.emitRoomCleared('room-id');
			Messages.state.remove((record) => record.rid === 'room-id');
			hooks.emitRoomState(false);

			// Must still be awaiting reload (not falsely recovered on clear()'s isLoading: false)
			Messages.state.store(makeMsg('other-msg', '2026-01-02T01:00:00.000Z', 'other-room-id'));
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Reload starts (isLoading: true) and then fails (isLoading: false without loaded-messages)
			hooks.emitRoomState(true);
			hooks.emitRoomState(false);
			expect(manager.getFirstUnreadRecordId()).toBeUndefined();

			// After recovery, real-time messages and real deletions recalculate normally again
			Messages.state.replaceAll([msg1, msg2]);
			hooks.emitRoomMessage(msg1);
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');
			Messages.state.delete('msg-1');
			expect(manager.getFirstUnreadRecordId()).toBe('msg-2');

			unsubscribe();
		});

		it('recalculates skipped updates from the current store when a started reload fails, without triggering on clear() isLoading:false', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			const msg2 = makeMsg('msg-2', '2026-01-03T00:00:00.000Z');
			Messages.state.replaceAll([msg1]);

			const manager = createManager();
			const unsubscribe = registerCleanup(manager.subscribeToMessages());
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// clear() removes messages and emits initial isLoading: false; must not recalculate yet
			hooks.emitRoomCleared('room-id');
			Messages.state.remove((record) => record.rid === 'room-id');
			hooks.emitRoomState(false);
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Reload starts; a realtime message arrives during reload and is skipped while awaiting reload
			hooks.emitRoomState(true);
			Messages.state.store(msg2);
			hooks.emitRoomMessage(msg2);
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Started reload settles without loaded-messages (failure) -> must recalculate from store
			hooks.emitRoomState(false);
			expect(manager.getFirstUnreadRecordId()).toBe('msg-2');

			unsubscribe();
		});

		it('ignores synchronous removal while RoomHistoryManager.isClosing is true without activating reload state', () => {
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			const msg2 = makeMsg('msg-2', '2026-01-03T00:00:00.000Z');
			Messages.state.replaceAll([msg1, msg2]);

			const manager = createManager();
			const unsubscribe = registerCleanup(manager.subscribeToMessages());

			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Simulate close() synchronously removing room messages while isClosing('room-id') is true
			(RoomHistoryManager.isClosing as jest.Mock).mockReturnValue(true);
			Messages.state.remove((record) => record.rid === 'room-id');
			(RoomHistoryManager.isClosing as jest.Mock).mockReturnValue(false);

			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			// Since close() did not activate isAwaitingReload, normal deletions still work
			Messages.state.replaceAll([msg1, msg2]);
			Messages.state.delete('msg-1');
			expect(manager.getFirstUnreadRecordId()).toBe('msg-2');

			unsubscribe();
		});

		it('still recalculates on real message deletions immediately before and after a cache reset', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			const msg2 = makeMsg('msg-2', '2026-01-03T00:00:00.000Z');
			const msg3 = makeMsg('msg-3', '2026-01-04T00:00:00.000Z');
			Messages.state.replaceAll([msg1, msg2, msg3]);

			const manager = createManager();
			const unsubscribe = registerCleanup(manager.subscribeToMessages());

			// Real deletion before reload
			Messages.state.delete('msg-1');
			expect(manager.getFirstUnreadRecordId()).toBe('msg-2');

			// Cache reset preserves msg-2 until reload finishes
			hooks.emitRoomCleared('room-id');
			Messages.state.remove((record) => record.rid === 'room-id');
			expect(manager.getFirstUnreadRecordId()).toBe('msg-2');

			// Reload completes with msg2 and msg3
			Messages.state.storeMany([msg2, msg3]);
			hooks.emitLoadedMessages('room-id');
			expect(manager.getFirstUnreadRecordId()).toBe('msg-2');

			// Real deletion after reload
			Messages.state.delete('msg-2');
			expect(manager.getFirstUnreadRecordId()).toBe('msg-3');

			unsubscribe();
		});

		it('accepts loaded-messages with undefined rid for backward compatibility', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			const reloadedMsg = makeMsg('reloaded-msg', '2026-01-03T00:00:00.000Z');
			Messages.state.replaceAll([msg1]);

			const manager = createManager();
			const unsubscribe = registerCleanup(manager.subscribeToMessages());

			hooks.emitRoomCleared('room-id');
			Messages.state.remove((record) => record.rid === 'room-id');
			expect(manager.getFirstUnreadRecordId()).toBe('msg-1');

			Messages.state.store(reloadedMsg);
			hooks.emitLoadedMessages(undefined);

			expect(manager.getFirstUnreadRecordId()).toBe('reloaded-msg');

			// Reload state is cleared, so real deletions recalculate immediately
			Messages.state.delete('reloaded-msg');
			expect(manager.getFirstUnreadRecordId()).toBeUndefined();

			unsubscribe();
		});

		it('resets reload flags on unsubscribe so re-subscribing mid-reload starts clean', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			const msg2 = makeMsg('msg-2', '2026-01-03T00:00:00.000Z');
			Messages.state.replaceAll([msg1, msg2]);

			const manager = createManager();
			const firstUnsubscribe = registerCleanup(manager.subscribeToMessages());

			hooks.emitRoomCleared('room-id');
			firstUnsubscribe();

			const secondUnsubscribe = registerCleanup(manager.subscribeToMessages());

			// New subscription must not be stuck in isAwaitingReload
			Messages.state.delete('msg-1');
			expect(manager.getFirstUnreadRecordId()).toBe('msg-2');

			manager.setIsUnreadMarkVisibleCallback(() => true);
			manager.attemptMarkAsRead();
			expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });

			secondUnsubscribe();
		});

		it('blocks automatic mark-as-read on focus, new messages, and subscription updates after a failed reload until history loads', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			const msg2 = makeMsg('msg-2', '2026-01-03T00:00:00.000Z');
			Messages.state.replaceAll([msg1]);

			const manager = createManager();
			registerCleanup(manager.subscribeToMessages());
			registerCleanup(manager.handleWindowEvents());

			// Start reload and fail without loaded-messages
			hooks.emitRoomCleared('room-id');
			Messages.state.remove((record) => record.rid === 'room-id');
			hooks.emitRoomState(true);
			hooks.emitRoomState(false);

			expect(manager.getFirstUnreadRecordId()).toBeUndefined();

			// Window focus after failed reload must not call subscriptions.read
			window.dispatchEvent(new Event('focus'));
			expect(sdk.rest.post).not.toHaveBeenCalled();

			// New message, subscription update, hasUserReachedLatestMessage, and another room loading must not unblock it
			manager.setHasUserReachedLatestMessageCallback(() => true);
			Messages.state.store(msg2);
			hooks.emitRoomMessage(msg2);
			manager.updateSubscription({
				rid: 'room-id',
				unread: 2,
				alert: true,
				ls: new Date('2026-01-01T00:00:00.000Z'),
			} as ISubscription);
			hooks.emitLoadedMessages('other-room-id');
			window.dispatchEvent(new Event('focus'));
			expect(sdk.rest.post).not.toHaveBeenCalled();

			// Successful history load for this room clears the block and allows focus to mark as read again
			hooks.emitLoadedMessages('room-id');
			window.dispatchEvent(new Event('focus'));
			expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });
		});

		it('still allows explicit Escape mark-as-read after a failed reload', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			Messages.state.replaceAll([msg1]);

			const manager = createManager();
			registerCleanup(manager.subscribeToMessages());
			registerCleanup(manager.handleWindowEvents());

			hooks.emitRoomCleared('room-id');
			Messages.state.remove((record) => record.rid === 'room-id');
			hooks.emitRoomState(true);
			hooks.emitRoomState(false);

			window.dispatchEvent(new Event('focus'));
			expect(sdk.rest.post).not.toHaveBeenCalled();

			window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
			expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });
		});

		it('keeps automatic mark-as-read blocked across unsubscribe and resubscribe after a failed reload until history loads', () => {
			const hooks = setupHistoryCallbacks();
			const msg1 = makeMsg('msg-1', '2026-01-02T00:00:00.000Z');
			Messages.state.replaceAll([msg1]);

			const manager = createManager();
			const firstUnsubscribe = registerCleanup(manager.subscribeToMessages());

			hooks.emitRoomCleared('room-id');
			Messages.state.remove((record) => record.rid === 'room-id');
			hooks.emitRoomState(true);
			hooks.emitRoomState(false);
			firstUnsubscribe();

			const secondUnsubscribe = registerCleanup(manager.subscribeToMessages());
			manager.setHasUserReachedLatestMessageCallback(() => true);
			manager.attemptMarkAsRead();
			expect(sdk.rest.post).not.toHaveBeenCalled();

			hooks.emitLoadedMessages('room-id');
			manager.attemptMarkAsRead();
			expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });

			secondUnsubscribe();
		});
	});
});

describe('ReadStateManager.markAsRead', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('should not mark as read a room the user is not subscribed to', async () => {
		await new ReadStateManager('room-id').markAsRead();

		expect(sdk.rest.post).not.toHaveBeenCalled();
	});
});

describe('ReadStateManager.clearUnreadMark', () => {
	const makeMessage = (id: string, tsIso: string, overrides: Partial<IMessage> = {}): IMessage => ({
		_id: id,
		rid: 'room-id',
		ts: new Date(tsIso),
		msg: `message ${id}`,
		u: { _id: 'other-user', username: 'other.user' },
		_updatedAt: new Date(tsIso),
		...overrides,
	});

	const setupRoomMessageHook = () => {
		let roomMessageCallback: ((msg: IMessage) => void) | undefined;

		(RoomHistoryManager.subscribeToRoomMessages as jest.Mock).mockImplementation((_rid: string, cb: (msg: IMessage) => void) => {
			roomMessageCallback = cb;
			return jest.fn();
		});

		return (msg: IMessage) => roomMessageCallback?.(msg);
	};

	it('keeps a cleared marker from returning on cached message A when message B arrives before ls advances', () => {
		const emitRoomMessage = setupRoomMessageHook();
		const msgA = makeMessage('msg-a', '2026-01-02T00:00:00.000Z');
		const msgB = makeMessage('msg-b', '2026-01-03T00:00:00.000Z');
		Messages.state.replaceAll([msgA]);

		const manager = createManager();
		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		expect(manager.getFirstUnreadRecordId()).toBe('msg-a');

		manager.clearUnreadMark();
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		// Subscription update before ls advances must not restore cached message A
		manager.updateSubscription({
			rid: 'room-id',
			unread: 2,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		// A genuinely new message B from another user creates a marker on B, not A
		Messages.state.store(msgB);
		emitRoomMessage(msgB);
		expect(manager.getFirstUnreadRecordId()).toBe('msg-b');

		unsubscribe();
	});

	it('ignores own messages and thread replies not shown in channel after clearUnreadMark', () => {
		const emitRoomMessage = setupRoomMessageHook();
		const msgA = makeMessage('msg-a', '2026-01-02T00:00:00.000Z');
		Messages.state.replaceAll([msgA]);

		const manager = createManager();
		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		expect(manager.getFirstUnreadRecordId()).toBe('msg-a');

		manager.clearUnreadMark();
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		const ownMessage = makeMessage('own-msg', '2026-01-03T00:00:00.000Z', {
			u: { _id: 'user-id', username: 'user' },
		});
		Messages.state.store(ownMessage);
		emitRoomMessage(ownMessage);
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		const hiddenThreadReply = makeMessage('thread-hidden', '2026-01-04T00:00:00.000Z', {
			tmid: 'msg-a',
			tshow: false,
		});
		Messages.state.store(hiddenThreadReply);
		emitRoomMessage(hiddenThreadReply);
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		const shownThreadReply = makeMessage('thread-shown', '2026-01-05T00:00:00.000Z', {
			tmid: 'msg-a',
			tshow: true,
		});
		Messages.state.store(shownThreadReply);
		emitRoomMessage(shownThreadReply);
		expect(manager.getFirstUnreadRecordId()).toBe('thread-shown');

		unsubscribe();
	});

	it('resets the cleared boundary when subscription.ls changes (Mark as unread)', () => {
		const msg0 = makeMessage('msg-0', '2026-01-01T12:00:00.000Z');
		const msgA = makeMessage('msg-a', '2026-01-02T00:00:00.000Z');
		Messages.state.replaceAll([msg0, msgA]);

		const manager = new ReadStateManager('room-id');
		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T18:00:00.000Z'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBe('msg-a');

		manager.clearUnreadMark();
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		// Same ls keeps the marker cleared
		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T18:00:00.000Z'),
		} as ISubscription);
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		// Marking an earlier message as unread updates ls and restores the marker
		manager.updateSubscription({
			rid: 'room-id',
			unread: 2,
			alert: true,
			ls: new Date('2026-01-01T11:59:59.999Z'),
		} as ISubscription);
		expect(manager.getFirstUnreadRecordId()).toBe('msg-0');

		// Advancing ls on read then marking msgA as unread also works
		manager.clearUnreadMark();
		manager.updateSubscription({
			rid: 'room-id',
			unread: 0,
			alert: false,
			ls: new Date('2026-01-02T01:00:00.000Z'),
		} as ISubscription);
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T23:59:59.999Z'),
		} as ISubscription);
		expect(manager.getFirstUnreadRecordId()).toBe('msg-a');
	});

	it('does not regress clearedUntil on repeated clearUnreadMark calls or let hidden thread replies hide visible messages', () => {
		const emitRoomMessage = setupRoomMessageHook();
		const msgA = makeMessage('msg-a', '2026-01-02T00:00:00.000Z');
		const hiddenThreadReply = makeMessage('thread-hidden', '2026-01-04T00:00:00.000Z', {
			tmid: 'msg-a',
			tshow: false,
		});
		const msgB = makeMessage('msg-b', '2026-01-03T00:00:00.000Z');
		Messages.state.replaceAll([msgA, hiddenThreadReply]);

		const manager = createManager();
		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		expect(manager.getFirstUnreadRecordId()).toBe('msg-a');

		manager.clearUnreadMark();
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		// Clearing again when cache is empty must not reset clearedUntil back to 0
		Messages.state.replaceAll([]);
		manager.clearUnreadMark();

		Messages.state.store(msgA);
		manager.updateSubscription({
			rid: 'room-id',
			unread: 1,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		// Visible message newer than msgA (even if older than the hidden thread reply) creates a marker
		Messages.state.store(msgB);
		emitRoomMessage(msgB);
		expect(manager.getFirstUnreadRecordId()).toBe('msg-b');

		unsubscribe();
	});

	it('creates a marker on a distinct message sharing the cleared message millisecond without restoring already-seen messages', () => {
		const emitRoomMessage = setupRoomMessageHook();
		const sharedTs = '2026-01-02T00:00:00.500Z';
		const msgA1 = makeMessage('msg-a1', sharedTs);
		const msgA2 = makeMessage('msg-a2', sharedTs);
		const msgB = makeMessage('msg-b', sharedTs);
		const msgC = makeMessage('msg-c', sharedTs);
		Messages.state.replaceAll([msgA1, msgA2]);

		const manager = createManager();
		const unsubscribe = registerCleanup(manager.subscribeToMessages());

		expect(manager.getFirstUnreadRecordId()).toBe('msg-a1');

		manager.clearUnreadMark();
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		// A distinct message arriving at the exact same millisecond must become the marker,
		// while neither msgA1 nor msgA2 returns.
		Messages.state.store(msgB);
		emitRoomMessage(msgB);
		expect(manager.getFirstUnreadRecordId()).toBe('msg-b');

		// Clearing again at the same millisecond excludes msgB too while allowing msgC later.
		manager.clearUnreadMark();
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		manager.updateSubscription({
			rid: 'room-id',
			unread: 3,
			alert: true,
			ls: new Date('2026-01-01T00:00:00.000Z'),
		} as ISubscription);
		expect(manager.getFirstUnreadRecordId()).toBeUndefined();

		Messages.state.store(msgC);
		emitRoomMessage(msgC);
		expect(manager.getFirstUnreadRecordId()).toBe('msg-c');

		unsubscribe();
	});
});
