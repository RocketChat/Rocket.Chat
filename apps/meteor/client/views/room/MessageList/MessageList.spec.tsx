import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import type { ReactNode } from 'react';

import type { MessageListProps } from './MessageList';
import { MessageList } from './MessageList';
import { useMessages } from './hooks/useMessages';
import { RoomManager } from '../../../lib/RoomManager';
import { useRoomSubscription } from '../contexts/RoomContext';
import { useFirstUnreadMessageId } from '../hooks/useFirstUnreadMessageId';

const mockVirtualizerHandle: {
	scrollToIndex: jest.Mock;
	scrollTo: jest.Mock;
	findItemIndex: jest.Mock;
	scrollOffset: number;
	scrollSize: number;
	viewportSize: number;
	cache?: unknown;
} = {
	scrollToIndex: jest.fn(),
	scrollTo: jest.fn(),
	findItemIndex: jest.fn((offset: number) => offset),
	scrollOffset: 0,
	scrollSize: 1000,
	viewportSize: 300,
	cache: undefined,
};

let lastVListCacheProp: unknown;

jest.mock('virtua', () => {
	const { Children, forwardRef, useImperativeHandle } = jest.requireActual<typeof import('react')>('react');

	return {
		// `virtua` renders a plain container and wraps every child in a `div` of its own, so the list markup
		// under test cannot rely on `ul`/`li` semantics.
		VList: forwardRef(
			(
				{
					children,
					onScroll,
					shift: _shift,
					keepMounted: _keepMounted,
					cache,
					...props
				}: {
					children: ReactNode;
					onScroll?: (offset: number) => void;
					shift?: boolean;
					keepMounted?: number[];
					cache?: unknown;
				},
				ref: any,
			) => {
				useImperativeHandle(ref, () => mockVirtualizerHandle);
				lastVListCacheProp = cache;
				return (
					<div data-testid='message-list' onScroll={() => onScroll?.(mockVirtualizerHandle.scrollOffset)} {...props}>
						{Children.map(children, (child) => (child ? <div>{child}</div> : child))}
					</div>
				);
			},
		),
	};
});

jest.mock('@rocket.chat/fuselage-hooks', () => ({
	useDebouncedCallback: (callback: (...args: any[]) => void) => callback,
}));

jest.mock('../../../lib/RoomManager', () => ({
	RoomManager: {
		getStore: jest.fn(),
	},
}));

jest.mock('./hooks/useMessages', () => ({
	useMessages: jest.fn(),
}));

jest.mock('./hooks/useTryToJumpToMessage', () => jest.fn());

jest.mock('../hooks/useFirstUnreadMessageId', () => ({
	useFirstUnreadMessageId: jest.fn(),
}));

jest.mock('../contexts/RoomContext', () => ({
	useRoomSubscription: jest.fn(() => undefined),
}));

jest.mock('../contexts/ChatContext', () => ({
	useChat: jest.fn(() => ({
		readStateManager: {
			setIsUnreadMarkVisibleCallback: jest.fn(),
		},
	})),
}));

jest.mock('./MessageListItem', () => ({
	MessageListItem: ({ message }: { message: IMessage }) => (
		<div role='listitem' data-testid='message-list-item'>
			{message.msg}
		</div>
	),
}));

jest.mock('./providers/MessageListProvider', () => ({ children }: { children: ReactNode }) => <>{children}</>);

jest.mock('../providers/SelectedMessagesProvider', () => ({
	SelectedMessagesProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

jest.mock('../body/LoadingMessagesIndicator', () => () => <span>Loading</span>);

jest.mock('../body/RetentionPolicyWarning', () => () => <span>Retention policy warning</span>);

jest.mock('../body/RoomForeword/RoomForeword', () => () => <span>Room foreword</span>);

const createMessage = (_id: string, ts = new Date()): IMessage =>
	({
		_id,
		rid: 'room-id',
		msg: `message ${_id}`,
		ts,
		_updatedAt: ts,
		u: {
			_id: 'user-id',
			username: 'user',
		},
	}) as IMessage;

const createScroller = (metrics: { scrollTop: number; scrollHeight: number; clientHeight: number }) => {
	const scroller = document.createElement('div');
	Object.defineProperties(scroller, {
		scrollTop: { get: () => metrics.scrollTop, configurable: true },
		scrollHeight: { get: () => metrics.scrollHeight, configurable: true },
		clientHeight: { get: () => metrics.clientHeight, configurable: true },
	});

	return {
		scroller,
		setMetrics: (next: Partial<typeof metrics>) => Object.assign(metrics, next),
	};
};

const defaultProps = {
	rid: 'room-id' as IRoom['_id'],
	canPreview: true,
	hasMorePreviousMessages: false,
	isLoadingMoreMessages: false,
	user: { _id: 'user-id', username: 'user' } as IUser,
	room: { _id: 'room-id', t: 'c' } as IRoom,
	retentionPolicy: undefined,
	hasMoreNextMessages: false,
	shouldJumpToBottom: false,
	setShouldJumpToBottom: jest.fn(),
	isAtBottom: { current: false },
	scrollerRef: { current: null },
	isJumpingToMessage: false,
	setIsJumpingToMessage: jest.fn(),
	setUnreadCount: jest.fn(),
	setLastMessageDate: jest.fn(),
	debouncedClearNewMessagesOnScroll: jest.fn(),
	handleDateScroll: jest.fn(),
	debouncedMessageRead: jest.fn(),
	setKeepAtBottom: jest.fn(),
};

describe('MessageList scroll position', () => {
	let root: ReturnType<typeof mockAppRoot>;

	beforeEach(() => {
		jest.clearAllMocks();
		mockVirtualizerHandle.scrollToIndex.mockClear();
		mockVirtualizerHandle.scrollTo.mockClear();
		mockVirtualizerHandle.findItemIndex.mockImplementation((offset: number) => offset);
		mockVirtualizerHandle.scrollOffset = 0;
		mockVirtualizerHandle.scrollSize = 1000;
		mockVirtualizerHandle.viewportSize = 300;
		mockVirtualizerHandle.cache = undefined;
		lastVListCacheProp = undefined;
		(useMessages as jest.Mock).mockReturnValue([createMessage('message-1'), createMessage('message-2')]);
		(useFirstUnreadMessageId as jest.Mock).mockReturnValue(undefined);
		(useRoomSubscription as jest.Mock).mockReturnValue(undefined);
		root = mockAppRoot().withSetting('Message_GroupingPeriod', 300).withUserPreference('displayAvatars', true);
	});

	it('should restore room scroll position based on store', () => {
		const store = {
			scroll: 123,
			atBottom: false,
			update: jest.fn(),
		};
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		expect(screen.getByTestId('message-list')).toBeInTheDocument();
		expect(mockVirtualizerHandle.scrollTo).toHaveBeenCalledWith(123);
		expect(mockVirtualizerHandle.scrollToIndex).not.toHaveBeenCalled();
	});

	it('should jump to bottom if atBottom is true', () => {
		const store = {
			scroll: 123,
			atBottom: true,
			update: jest.fn(),
		};
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);

		render(<MessageList {...defaultProps} shouldJumpToBottom={true} />, { wrapper: root.build() });

		expect(mockVirtualizerHandle.scrollToIndex).toHaveBeenCalledWith(2, { align: 'center' });
	});

	it('should jump to bottom if unreads are present', () => {
		const store = {
			scroll: 123,
			atBottom: false,
			update: jest.fn(),
		};
		(useFirstUnreadMessageId as jest.Mock).mockReturnValue('message-1');
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);

		render(<MessageList {...defaultProps} shouldJumpToBottom={true} />, { wrapper: root.build() });

		expect(defaultProps.setShouldJumpToBottom).toHaveBeenCalledWith(true);
	});

	it('should jump to bottom if a listed message is unread before the first unread message is known', () => {
		const store = {
			scroll: 123,
			atBottom: false,
			update: jest.fn(),
		};
		const unreadMessage = { ...createMessage('message-2', new Date('2026-01-02')), u: { _id: 'other-user-id', username: 'other' } };
		(useMessages as jest.Mock).mockReturnValue([createMessage('message-1', new Date('2026-01-01')), unreadMessage]);
		(useRoomSubscription as jest.Mock).mockReturnValue({ rid: 'room-id', unread: 1, alert: true, ls: new Date('2026-01-01T12:00:00Z') });
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		expect(defaultProps.setShouldJumpToBottom).toHaveBeenCalledWith(true);
		expect(mockVirtualizerHandle.scrollTo).not.toHaveBeenCalled();
	});

	it.each([
		['only a thread reply is unread', { tmid: 'thread-id', u: { _id: 'other-user-id', username: 'other' } }],
		['the only newer message was sent by the user', {}],
	])('should restore the scroll position if %s', (_, overrides) => {
		const store = {
			scroll: 123,
			atBottom: false,
			update: jest.fn(),
		};
		const newerMessage = { ...createMessage('message-2', new Date('2026-01-02')), ...overrides };
		(useMessages as jest.Mock).mockReturnValue([createMessage('message-1', new Date('2026-01-01')), newerMessage]);
		// The subscription still flags the room, as a thread reply or an unread count of hidden messages would
		(useRoomSubscription as jest.Mock).mockReturnValue({ rid: 'room-id', unread: 1, alert: true, ls: new Date('2026-01-01T12:00:00Z') });
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		expect(mockVirtualizerHandle.scrollTo).toHaveBeenCalledWith(123);
		expect(defaultProps.setShouldJumpToBottom).not.toHaveBeenCalledWith(true);
	});

	it('should report the top visible message without waiting for a scroll', () => {
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: true, update: jest.fn() });
		// the top padding offset lands on the first message, right after the foreword
		mockVirtualizerHandle.scrollOffset = 22;
		const messages = [createMessage('message-1', new Date('2026-01-01')), createMessage('message-2', new Date('2026-01-02'))];
		(useMessages as jest.Mock).mockReturnValue(messages);

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		expect(defaultProps.setLastMessageDate).toHaveBeenCalledWith(messages[0].ts);
	});

	it('should do nothing if no previous scroll position is stored', () => {
		const store = {
			scroll: undefined,
			atBottom: false,
			update: jest.fn(),
		};
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		expect(screen.getByTestId('message-list')).toBeInTheDocument();
		expect(mockVirtualizerHandle.scrollToIndex).not.toHaveBeenCalled();
		expect(mockVirtualizerHandle.scrollTo).not.toHaveBeenCalled();
	});

	it('should update store based on scroll position', async () => {
		const store = {
			scroll: 1,
			atBottom: false,
			update: jest.fn(),
		};
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);
		mockVirtualizerHandle.scrollOffset = 50;

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		fireEvent.scroll(screen.getByTestId('message-list'));

		await waitFor(() => {
			expect(store.update).toHaveBeenCalledWith({ scroll: 50, atBottom: false, cache: undefined, cacheMessageCount: 2 });
		});
	});

	it('should stay at the bottom when the window grows before the virtualizer has measured it', () => {
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: true, update: jest.fn() });
		mockVirtualizerHandle.scrollOffset = 2760;
		mockVirtualizerHandle.scrollSize = 3609;
		mockVirtualizerHandle.viewportSize = 493;
		const scroller = document.createElement('div');
		Object.defineProperties(scroller, {
			scrollHeight: { value: 3640 },
			clientHeight: { value: 880 },
			scrollTop: { value: 2760 },
		});
		const isAtBottom = { current: false };

		render(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />, { wrapper: root.build() });

		fireEvent.scroll(screen.getByTestId('message-list'));

		expect(isAtBottom.current).toBe(true);
	});

	it('should keep following the latest messages when a custom emoji row grows below the viewport', () => {
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: true, update: jest.fn() });
		const { scroller, setMetrics } = createScroller({ scrollTop: 500, scrollHeight: 1000, clientHeight: 500 });
		const isAtBottom = { current: true };

		const { rerender } = render(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />, {
			wrapper: root.build(),
		});

		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(true);

		// Custom CSS makes the emoji row taller, so the list grows below the viewport after it settles.
		setMetrics({ scrollHeight: 1140 });
		fireEvent.scroll(screen.getByTestId('message-list'));

		expect(isAtBottom.current).toBe(true);

		(useMessages as jest.Mock).mockReturnValue([createMessage('message-1'), createMessage('message-2'), createMessage('message-3')]);
		mockVirtualizerHandle.scrollSize = 1140;
		mockVirtualizerHandle.scrollToIndex.mockClear();

		rerender(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />);

		expect(mockVirtualizerHandle.scrollToIndex).toHaveBeenCalledWith(3, { align: 'end' });
	});

	it('should keep following when a measurement clamps the scroll offset before the content grows again', () => {
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: true, update: jest.fn() });
		const { scroller, setMetrics } = createScroller({ scrollTop: 500, scrollHeight: 1000, clientHeight: 500 });
		const isAtBottom = { current: true };

		render(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />, { wrapper: root.build() });

		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(true);

		// The emoji row is measured smaller, so the browser clamps the offset.
		setMetrics({ scrollTop: 440, scrollHeight: 940 });
		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(true);

		// It then settles taller, leaving part of the content below the viewport.
		setMetrics({ scrollHeight: 1040 });
		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(true);

		// A later scroll that only moves the viewport up is the user leaving the latest messages.
		setMetrics({ scrollTop: 300 });
		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(false);
	});

	it('should keep following the bottom across consecutive custom emoji messages measured after they are sent', () => {
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: true, update: jest.fn() });
		const { scroller, setMetrics } = createScroller({ scrollTop: 500, scrollHeight: 1000, clientHeight: 500 });
		const isAtBottom = { current: true };
		const messages = [createMessage('message-1'), createMessage('message-2')];

		const { rerender } = render(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />, {
			wrapper: root.build(),
		});

		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(true);

		for (let count = 3; count <= 5; count++) {
			messages.push(createMessage(`message-${count}`));
			(useMessages as jest.Mock).mockReturnValue([...messages]);
			mockVirtualizerHandle.scrollSize += 80;
			setMetrics({ scrollHeight: 1000 + (count - 2) * 80 });
			mockVirtualizerHandle.scrollToIndex.mockClear();

			rerender(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />);

			expect(mockVirtualizerHandle.scrollToIndex).toHaveBeenCalledWith(count, { align: 'end' });

			// The row is measured after the list scrolled, pushing the bottom further away.
			fireEvent.scroll(screen.getByTestId('message-list'));

			expect(isAtBottom.current).toBe(true);
		}
	});

	it('should stop following the latest messages when the user scrolls up', () => {
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: true, update: jest.fn() });
		const { scroller, setMetrics } = createScroller({ scrollTop: 500, scrollHeight: 1000, clientHeight: 500 });
		const isAtBottom = { current: true };

		const { rerender } = render(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />, {
			wrapper: root.build(),
		});

		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(true);

		setMetrics({ scrollTop: 300 });
		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(false);

		(useMessages as jest.Mock).mockReturnValue([createMessage('message-1'), createMessage('message-2'), createMessage('message-3')]);
		mockVirtualizerHandle.scrollSize = 1080;
		mockVirtualizerHandle.scrollToIndex.mockClear();

		rerender(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />);

		expect(mockVirtualizerHandle.scrollToIndex).not.toHaveBeenCalled();
		expect(isAtBottom.current).toBe(false);
	});

	it('should follow the latest messages again once the user scrolls back to the bottom', () => {
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: true, update: jest.fn() });
		const { scroller, setMetrics } = createScroller({ scrollTop: 300, scrollHeight: 1000, clientHeight: 500 });
		const isAtBottom = { current: false };

		const { rerender } = render(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />, {
			wrapper: root.build(),
		});

		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(false);

		setMetrics({ scrollTop: 500 });
		fireEvent.scroll(screen.getByTestId('message-list'));
		expect(isAtBottom.current).toBe(true);

		(useMessages as jest.Mock).mockReturnValue([createMessage('message-1'), createMessage('message-2'), createMessage('message-3')]);
		mockVirtualizerHandle.scrollSize = 1080;
		mockVirtualizerHandle.scrollToIndex.mockClear();

		rerender(<MessageList {...defaultProps} isAtBottom={isAtBottom} scrollerRef={{ current: scroller }} />);

		expect(mockVirtualizerHandle.scrollToIndex).toHaveBeenCalledWith(3, { align: 'end' });
	});

	it('should persist the virtualizer cache snapshot alongside the scroll position and the message count it was measured against', async () => {
		const store = {
			scroll: 1,
			atBottom: false,
			update: jest.fn(),
		};
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);
		mockVirtualizerHandle.scrollOffset = 50;
		const cacheSnapshot = { fakeCache: true };
		mockVirtualizerHandle.cache = cacheSnapshot;

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		fireEvent.scroll(screen.getByTestId('message-list'));

		await waitFor(() => {
			expect(store.update).toHaveBeenCalledWith({ scroll: 50, atBottom: false, cache: cacheSnapshot, cacheMessageCount: 2 });
		});
	});

	it('should seed the virtualizer with the cache snapshot stored for the room when the message count still matches', () => {
		const cacheSnapshot = { fakeCache: true };
		const store = {
			scroll: 123,
			atBottom: false,
			cache: cacheSnapshot,
			cacheMessageCount: 2,
			update: jest.fn(),
		};
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		expect(lastVListCacheProp).toBe(cacheSnapshot);
	});

	it('should not seed the virtualizer with a cache snapshot captured at a different message count', () => {
		const cacheSnapshot = { fakeCache: true };
		const store = {
			scroll: 123,
			atBottom: false,
			cache: cacheSnapshot,
			cacheMessageCount: 5,
			update: jest.fn(),
		};
		(RoomManager.getStore as jest.Mock).mockReturnValue(store);

		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		expect(lastVListCacheProp).toBeUndefined();
	});
});

describe('MessageList accessibility', () => {
	let root: ReturnType<typeof mockAppRoot>;

	beforeEach(() => {
		jest.clearAllMocks();
		(useMessages as jest.Mock).mockReturnValue([createMessage('message-1'), createMessage('message-2')]);
		(useFirstUnreadMessageId as jest.Mock).mockReturnValue(undefined);
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: false, update: jest.fn() });
		root = mockAppRoot().withSetting('Message_GroupingPeriod', 300).withUserPreference('displayAvatars', true);
	});

	it('should render a labelled list exposing every message as a list item', () => {
		render(<MessageList {...defaultProps} />, { wrapper: root.build() });

		const list = screen.getByRole('list');

		expect(list).toHaveAccessibleName();
		// the two messages plus the foreword
		expect(within(list).getAllByRole('listitem')).toHaveLength(3);
	});

	const states: [string, Partial<MessageListProps>][] = [
		['default', {}],
		['loading previous messages', { hasMorePreviousMessages: true, isLoadingMoreMessages: true }],
		['loading next messages', { hasMoreNextMessages: true, isLoadingMoreMessages: true }],
		[
			'showing the retention policy warning',
			{ retentionPolicy: { enabled: true, isActive: true, filesOnly: false, excludePinned: false, ignoreThreads: false, maxAge: 30 } },
		],
		['without preview permission', { canPreview: false }],
	];

	it.each(states)('should have no accessibility violations when %s', async (_state, props) => {
		const { container } = render(<MessageList {...defaultProps} {...props} />, { wrapper: root.build() });

		expect(await axe(container)).toHaveNoViolations();
	});
});
