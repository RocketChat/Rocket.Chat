import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { ReactNode } from 'react';

import { useMatrixOutbox } from '../../../lib/chats/matrixOutbox';
import { RoomHistoryManager } from '../../../lib/RoomHistoryManager';
import { RoomManager } from '../../../lib/RoomManager';
import { useChat } from '../contexts/ChatContext';
import { useRoomSubscription } from '../contexts/RoomContext';
import { useFirstUnreadMessageId } from '../hooks/useFirstUnreadMessageId';
import { useMessages } from './hooks/useMessages';
import type { MessageListProps } from './MessageList';
import { MessageList } from './MessageList';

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

jest.mock('../../../lib/RoomHistoryManager', () => ({
	RoomHistoryManager: { isLoading: jest.fn(), getMore: jest.fn(), getMoreNext: jest.fn() },
}));

jest.mock('../../../lib/RoomManager', () => ({
	RoomManager: {
		getStore: jest.fn(),
	},
}));

jest.mock('./hooks/useMessages', () => ({
	useMessages: jest.fn(),
}));

jest.mock('../../../lib/chats/matrixOutbox', () => ({ useMatrixOutbox: jest.fn().mockReturnValue([]) }));

jest.mock('../../../components/message/list/MessageListContext', () => ({
	useMessageListFormatDate: () => (date: Date) => date.toDateString(),
	useMessageListFormatTime: () => (date: Date) => date.toTimeString(),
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

describe('Matrix local echo', () => {
	const entry = {
		id: 'first',
		rid: 'room-id',
		uid: 'user-id',
		text: '<a href="https://example.com">first</a>',
		ts: new Date('2026-04-04T12:00:00Z'),
		status: 'sending' as const,
		retry: jest.fn(),
		dismiss: jest.fn(),
	};

	beforeEach(() => {
		jest.clearAllMocks();
		jest.mocked(useMessages).mockReturnValue([]);
		(RoomManager.getStore as jest.Mock).mockReturnValue({ atBottom: true, update: jest.fn() });
		jest.mocked(useMatrixOutbox).mockReturnValue([]);
	});

	afterEach(() => {
		jest.mocked(useMatrixOutbox).mockReturnValue([]);
	});

	it('shows rapid sends at the bottom of an empty room before measurement, then replaces only the matching echo', () => {
		const props = { ...defaultProps, isAtBottom: { current: true } };
		const { rerender } = render(<MessageList {...props} />, { wrapper: mockAppRoot().withJohnDoe().build() });
		mockVirtualizerHandle.scrollToIndex.mockClear();

		jest.mocked(useMatrixOutbox).mockReturnValue([entry, { ...entry, id: 'second', text: 'another message' }]);
		rerender(<MessageList {...props} />);
		const list = within(screen.getByRole('list'));
		expect(list.getAllByRole('document').map((body) => body.textContent)).toEqual([entry.text, 'another message']);
		expect(list.queryByRole('link')).not.toBeInTheDocument();
		expect(list.queryByRole('button')).not.toBeInTheDocument();
		expect(list.getAllByRole('document', { busy: true })).toHaveLength(2);
		expect(list.queryByText('Sending')).not.toBeInTheDocument();
		expect(mockVirtualizerHandle.scrollToIndex).toHaveBeenLastCalledWith(2, { align: 'end' });

		jest.mocked(useMessages).mockReturnValue([createMessage('first')]);
		rerender(<MessageList {...props} />);
		expect(list.getByText('message first')).toBeVisible();
		expect(list.queryByText(entry.text)).not.toBeInTheDocument();
		expect(list.getByText('another message')).toBeVisible();
	});

	it('separates reviewing sealed recipients from sending to them', async () => {
		const review = jest.fn();
		const failed = { ...entry, status: 'failed' as const, review, error: 'Federation_Matrix_Outbox_sealed_recipients' };
		jest.mocked(useMatrixOutbox).mockReturnValue([failed]);
		const { rerender } = render(<MessageList {...defaultProps} />, { wrapper: mockAppRoot().withJohnDoe().build() });
		expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Outbox_review' }));
		expect(review).toHaveBeenCalledTimes(1);
		expect(entry.retry).not.toHaveBeenCalled();
		const reviewed = { peers: ['@me:rc1', '@new:rc2'], confirm: jest.fn(), cancel: jest.fn() };
		jest.mocked(useMatrixOutbox).mockReturnValue([{ ...failed, reviewed }]);
		rerender(<MessageList {...defaultProps} />);
		for (const peer of reviewed.peers) expect(screen.getByText(peer)).toBeVisible();
		await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
		expect(reviewed.cancel).toHaveBeenCalledTimes(1);
		expect(reviewed.confirm).not.toHaveBeenCalled();
		await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_Outbox_send_new' }));
		expect(reviewed.confirm).toHaveBeenCalledTimes(1);
	});

	it('allows cancellation only while waiting, and offers retry and dismissal only on failure', async () => {
		const cancel = jest.fn();
		jest.mocked(useMatrixOutbox).mockReturnValue([{ ...entry, cancel }]);
		const { rerender, container } = render(<MessageList {...defaultProps} />, { wrapper: mockAppRoot().withJohnDoe().build() });
		expect(screen.getByRole('status')).toHaveTextContent('Federation_Matrix_Send_waiting_devices');
		await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
		expect(cancel).toHaveBeenCalledTimes(1);
		expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();

		jest.mocked(useMatrixOutbox).mockReturnValue([{ ...entry, status: 'failed', error: 'Federation_Matrix_Unsigned_device' }]);
		rerender(<MessageList {...defaultProps} />);
		expect(screen.getByRole('alert')).toHaveTextContent('Federation_Matrix_Unsigned_device');
		expect(screen.getByText(entry.text)).toBeVisible();
		expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
		expect(entry.retry).toHaveBeenCalledTimes(1);
		await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
		expect(entry.dismiss).toHaveBeenCalledTimes(1);
		expect(await axe(container)).toHaveNoViolations();
	});
});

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

	it('keeps both page directions reachable even when all loaded messages collapse to one row', async () => {
		const gap = (id: string) => ({
			...createMessage(id, new Date(0)),
			t: 'e2e',
			e2e: 'pending',
			matrixError: 'delayed',
			content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'encrypted', session_id: 'session' },
		});
		(useMessages as jest.Mock).mockReturnValue([gap('a'), gap('b'), gap('c')]);
		(RoomManager.getStore as jest.Mock).mockReturnValue({ atBottom: true, update: jest.fn() });
		const list = <MessageList {...defaultProps} hasMorePreviousMessages hasMoreNextMessages />;
		const { rerender } = render(list, { wrapper: root.build() });
		expect(screen.getAllByTestId('message-list-item')).toHaveLength(1);
		await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_History_older' }));
		expect(RoomHistoryManager.getMore).toHaveBeenCalledWith('room-id');
		await userEvent.click(screen.getByRole('button', { name: 'Federation_Matrix_History_newer' }));
		expect(RoomHistoryManager.getMoreNext).toHaveBeenCalledWith('room-id');

		(useMessages as jest.Mock).mockReturnValue([gap('a'), { ...gap('b'), e2e: 'done', msg: 'Readable now' }, gap('c')]);
		rerender(<MessageList {...defaultProps} hasMorePreviousMessages hasMoreNextMessages />);
		expect(screen.getAllByTestId('message-list-item').map((item) => item.textContent)).toEqual(['message a', 'Readable now', 'message c']);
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

describe('MessageList unread mark', () => {
	const setIsUnreadMarkVisibleCallback = jest.fn();
	const isUnreadMarkVisible = () => setIsUnreadMarkVisibleCallback.mock.lastCall?.[0]();

	beforeEach(() => {
		setIsUnreadMarkVisibleCallback.mockClear();
		(useChat as jest.Mock).mockReturnValue({ readStateManager: { setIsUnreadMarkVisibleCallback } });
		(RoomManager.getStore as jest.Mock).mockReturnValue({ scroll: undefined, atBottom: true, update: jest.fn() });
		(useMessages as jest.Mock).mockReturnValue(['a', 'b', 'c', 'd'].map((id) => createMessage(id)));
		(useRoomSubscription as jest.Mock).mockReturnValue(undefined);
		// One row per pixel: the viewport shows the rows from `scrollOffset` to `scrollOffset + viewportSize`.
		mockVirtualizerHandle.findItemIndex.mockImplementation((offset: number) => offset);
		mockVirtualizerHandle.scrollOffset = 2;
		mockVirtualizerHandle.viewportSize = 0;
	});

	it.each([
		[true, 'b'],
		[false, 'c'],
	])('is visible only on the row of the first unread message (canPreview: %s)', (canPreview, visibleId) => {
		const wrapper = mockAppRoot().build();
		(useFirstUnreadMessageId as jest.Mock).mockReturnValue('a');
		const { rerender } = render(<MessageList {...defaultProps} canPreview={canPreview} />, { wrapper });
		expect(isUnreadMarkVisible()).toBe(false);

		(useFirstUnreadMessageId as jest.Mock).mockReturnValue(visibleId);
		rerender(<MessageList {...defaultProps} canPreview={canPreview} />);
		expect(isUnreadMarkVisible()).toBe(true);
	});

	it('is not visible when nothing is unread', () => {
		(useFirstUnreadMessageId as jest.Mock).mockReturnValue(undefined);
		render(<MessageList {...defaultProps} />, { wrapper: mockAppRoot().build() });

		expect(isUnreadMarkVisible()).toBe(false);
	});
});
