import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';

import { ROOM_LIST_FILTERS, isDraftRoom, isMentionRoom, matchesRoomListFilter } from './roomListFilters';

const room = (overrides: Partial<SubscriptionWithRoom> = {}) => ({ rid: 'rid', ...overrides }) as SubscriptionWithRoom;

describe('isMentionRoom', () => {
	it.each([
		['a mention in the room', { userMentions: 1 }],
		['a mention in a thread', { tunreadUser: ['tmid'] }],
	])('finds %s', (_reason, overrides) => {
		expect(isMentionRoom(room(overrides))).toBe(true);
	});

	it('leaves out a room where only everyone was called', () => {
		expect(isMentionRoom(room({ groupMentions: 2, tunreadGroup: ['tmid'], unread: 2 }))).toBe(false);
	});

	it('leaves out a room whose mention badge the reader switched off', () => {
		expect(isMentionRoom(room({ hideMentionStatus: true, userMentions: 3, tunreadUser: ['tmid'] }))).toBe(false);
	});
});

describe('isDraftRoom', () => {
	it.each([
		['its own draft', { draft: 'hello' }],
		['a draft in one of its threads', { threadDrafts: { tmid: 'reply' } }],
	])('finds a room holding %s', (_reason, overrides) => {
		expect(isDraftRoom(room(overrides))).toBe(true);
	});

	it('leaves out a room with nothing unsent', () => {
		expect(isDraftRoom(room({ draft: '', threadDrafts: { tmid: '' } }))).toBe(false);
	});
});

describe('matchesRoomListFilter', () => {
	it('judges each filter by what it is named after', () => {
		const unread = room({ unread: 1 });
		const mentioned = room({ unread: 1, userMentions: 1 });
		const drafted = room({ draft: 'hello' });

		const matches = (subject: SubscriptionWithRoom) => ROOM_LIST_FILTERS.filter((filter) => matchesRoomListFilter(subject, filter));

		expect(matches(unread)).toEqual(['unread']);
		expect(matches(mentioned)).toEqual(['unread', 'mentions']);
		expect(matches(drafted)).toEqual(['drafts']);
		expect(matches(room())).toEqual([]);
	});

	it('keeps an unread room the reader switched off out of the unread filter', () => {
		expect(matchesRoomListFilter(room({ hideUnreadStatus: true, unread: 4 }), 'unread')).toBe(false);
	});
});
