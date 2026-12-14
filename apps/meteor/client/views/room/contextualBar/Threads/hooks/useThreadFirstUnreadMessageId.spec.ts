import type { ISubscription } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook } from '@testing-library/react';

import { useThreadFirstUnreadMessageId } from './useThreadFirstUnreadMessageId';
import { useThreadUnreadSince } from './useThreadUnreadSince';
import { createFakeMessage } from '../../../../../../tests/mocks/data';

let subscription: Partial<ISubscription> | undefined;

jest.mock('../../../contexts/RoomContext', () => ({
	useRoomSubscription: () => subscription,
}));

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 10, minute));

const reply = (_id: string, minute: number, userId = 'other.user', tmid = 'thread-id') =>
	createFakeMessage({ _id, tmid, ts: at(minute), u: { _id: userId, username: userId } });

const messages = [reply('r1', 0), reply('r2', 5), reply('own', 10, 'john.doe'), reply('r3', 12), reply('r4', 15)];

type Props = { tmid: string; list: typeof messages; hasPreviousPage: boolean };

const renderThread = (initialProps: Partial<Props> = {}) =>
	renderHook(({ tmid, list, hasPreviousPage }: Props) => useThreadFirstUnreadMessageId(useThreadUnreadSince(tmid), list, hasPreviousPage), {
		initialProps: { tmid: 'thread-id', list: messages, hasPreviousPage: false, ...initialProps },
		wrapper: mockAppRoot().withJohnDoe().build(),
	});

describe('useThreadFirstUnreadMessageId', () => {
	it('marks the first reply from another user sent at or after the first unread time', () => {
		subscription = { tunreadSince: { 'thread-id': at(10) } };

		const { result } = renderThread();

		expect(result.current).toBe('r3');
	});

	it('keeps the mark after reading the thread clears the time from the subscription', () => {
		subscription = { tunreadSince: { 'thread-id': at(12) } };

		const { result, rerender } = renderThread();
		subscription = { tunreadSince: {} };
		rerender({ tmid: 'thread-id', list: messages, hasPreviousPage: false });

		expect(result.current).toBe('r3');
	});

	it('marks the first unread reply of the other thread after switching threads', () => {
		subscription = { tunreadSince: { 'thread-id': at(12), 'other-thread': at(7) } };
		const otherMessages = [reply('o1', 3, 'other.user', 'other-thread'), reply('o2', 7, 'other.user', 'other-thread')];

		const { result, rerender } = renderThread();
		expect(result.current).toBe('r3');

		rerender({ tmid: 'other-thread', list: otherMessages, hasPreviousPage: false });

		expect(result.current).toBe('o2');
	});

	it('marks nothing while older replies that may be unread are not loaded', () => {
		subscription = { tunreadSince: { 'thread-id': at(0) } };
		const unreadReplies = [reply('r1', 0), reply('r2', 5), reply('r3', 12), reply('r4', 15)];

		const { result, rerender } = renderThread({ list: unreadReplies.slice(2), hasPreviousPage: true });
		expect(result.current).toBeUndefined();

		rerender({ tmid: 'thread-id', list: unreadReplies, hasPreviousPage: false });

		expect(result.current).toBe('r1');
	});

	it('marks the oldest loaded reply when it is the first unread reply', () => {
		subscription = { tunreadSince: { 'thread-id': at(12) } };

		const { result } = renderThread({ list: messages.slice(3), hasPreviousPage: true });

		expect(result.current).toBe('r3');
	});

	it('keeps the mark removed when the user replies before older unread replies are loaded', () => {
		subscription = { tunreadSince: { 'thread-id': at(0) } };
		const unreadReplies = [reply('r1', 0), reply('r2', 5), reply('r3', 12), reply('r4', 15)];

		const { result, rerender } = renderThread({ list: unreadReplies.slice(2), hasPreviousPage: true });
		rerender({ tmid: 'thread-id', list: [...unreadReplies.slice(2), reply('answer', 20, 'john.doe')], hasPreviousPage: true });
		rerender({ tmid: 'thread-id', list: unreadReplies, hasPreviousPage: false });

		expect(result.current).toBeUndefined();
	});

	it('keeps the mark removed after the user deletes the reply that removed it', () => {
		subscription = { tunreadSince: { 'thread-id': at(12) } };

		const { result, rerender } = renderThread();
		rerender({ tmid: 'thread-id', list: [...messages, reply('answer', 20, 'john.doe')], hasPreviousPage: false });
		expect(result.current).toBeUndefined();

		rerender({ tmid: 'thread-id', list: messages, hasPreviousPage: false });

		expect(result.current).toBeUndefined();
	});

	it('keeps the mark when the reply of the user fails to send', () => {
		subscription = { tunreadSince: { 'thread-id': at(12) } };

		const { result, rerender } = renderThread();
		rerender({ tmid: 'thread-id', list: [...messages, { ...reply('answer', 20, 'john.doe'), temp: true }], hasPreviousPage: false });
		expect(result.current).toBe('r3');

		rerender({ tmid: 'thread-id', list: messages, hasPreviousPage: false });

		expect(result.current).toBe('r3');
	});

	it('marks nothing when the thread has no unread replies', () => {
		subscription = {};

		const { result } = renderThread();

		expect(result.current).toBeUndefined();
	});
});
