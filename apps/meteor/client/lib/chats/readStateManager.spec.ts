import type { ISubscription } from '@rocket.chat/core-typings';

import { ReadStateManager } from './readStateManager';
import { Messages } from '../../stores';
import { RoomHistoryManager } from '../RoomHistoryManager';
import { sdk } from '../SDKClient';

jest.mock('../SDKClient', () => ({
	sdk: { rest: { post: jest.fn(() => Promise.resolve()) } },
}));

jest.mock('../RoomHistoryManager', () => ({
	RoomHistoryManager: {
		getRoom: jest.fn(() => ({ unreadNotLoaded: 0 })),
		updateRoom: jest.fn(),
		on: jest.fn(),
	},
}));

jest.mock('../LegacyRoomManager', () => ({
	LegacyRoomManager: { setPropertyByRid: jest.fn() },
}));

jest.mock('../../stores', () => ({
	Messages: { state: { findFirst: jest.fn(() => ({ _id: 'first-unread' })) } },
}));

jest.mock('../user', () => ({
	getUserId: () => 'user-id',
}));

const createManager = () => {
	const manager = new ReadStateManager('room-id');
	manager.updateSubscription({ rid: 'room-id', unread: 3, alert: true, ls: new Date('2026-01-01') } as ISubscription);
	return manager;
};

describe('ReadStateManager.attemptMarkAsRead', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.spyOn(document, 'hasFocus').mockReturnValue(true);
		(RoomHistoryManager.getRoom as jest.Mock).mockReturnValue({ unreadNotLoaded: 0 });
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

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('ReadStateManager.updateSubscription', () => {
	it('should preserve the first unread record when the subscription becomes read', () => {
		const manager = createManager();
		expect(manager.getFirstUnreadRecordId()).toBe('first-unread');

		manager.updateSubscription({
			rid: 'room-id',
			unread: 0,
			alert: false,
			ls: new Date('2026-01-02'),
		} as ISubscription);

		expect(manager.getFirstUnreadRecordId()).toBe('first-unread');
	});
});

describe('ReadStateManager.handleWindowEvents', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		(sdk.rest.post as jest.Mock).mockResolvedValue({});
	});

	it('should mark as read and clear the first unread record after markAsRead resolves when Escape is pressed', async () => {
		const manager = createManager();
		expect(manager.getFirstUnreadRecordId()).toBe('first-unread');

		const cleanup = manager.handleWindowEvents();
		try {
			window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));

			expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });
			expect(manager.getFirstUnreadRecordId()).toBe('first-unread');

			await flushPromises();

			expect(manager.getFirstUnreadRecordId()).toBeUndefined();
		} finally {
			cleanup();
		}
	});

	it('should keep the first unread record when markAsRead rejects on Escape', async () => {
		const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
		(sdk.rest.post as jest.Mock).mockRejectedValueOnce(new Error('Network error'));
		const manager = createManager();
		expect(manager.getFirstUnreadRecordId()).toBe('first-unread');

		const cleanup = manager.handleWindowEvents();
		try {
			window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));

			await flushPromises();

			expect(sdk.rest.post).toHaveBeenCalledWith('/v1/subscriptions.read', { rid: 'room-id' });
			expect(manager.getFirstUnreadRecordId()).toBe('first-unread');
			expect(consoleErrorSpy).toHaveBeenCalled();
		} finally {
			consoleErrorSpy.mockRestore();
			cleanup();
		}
	});

	it('should keep a newer unread mark when Escape read request resolves after another message updates it', async () => {
		let resolveRead!: (value?: unknown) => void;
		(sdk.rest.post as jest.Mock).mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveRead = resolve;
				}),
		);
		const hasFocusSpy = jest.spyOn(document, 'hasFocus').mockReturnValue(false);
		const manager = createManager();
		expect(manager.getFirstUnreadRecordId()).toBe('first-unread');

		const cleanup = manager.handleWindowEvents();
		try {
			window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));

			(Messages.state.findFirst as jest.Mock).mockReturnValueOnce({ _id: 'newer-unread' });
			manager.updateSubscription({
				rid: 'room-id',
				unread: 1,
				alert: true,
				ls: new Date('2026-01-02'),
			} as ISubscription);
			expect(manager.getFirstUnreadRecordId()).toBe('newer-unread');

			resolveRead({});
			await flushPromises();

			expect(manager.getFirstUnreadRecordId()).toBe('newer-unread');
		} finally {
			hasFocusSpy.mockRestore();
			cleanup();
		}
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
