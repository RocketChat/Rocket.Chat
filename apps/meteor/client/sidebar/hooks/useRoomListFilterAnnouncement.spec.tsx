import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook } from '@testing-library/react';

import type { SidebarRoomListGroup } from './useRoomList';
import { useRoomListFilterAnnouncement } from './useRoomListFilterAnnouncement';
import type { RoomListFilter } from '../lib/roomListFilters';

const group = (key: string, rooms: number): SidebarRoomListGroup =>
	({
		key,
		title: key,
		rooms: Array.from({ length: rooms }, (_, index) => ({ _id: `${key}-${index}` })),
	}) as unknown as SidebarRoomListGroup;

const appRoot = mockAppRoot()
	.withTranslations('en', 'core', {
		Rooms_listed_unread_one: '{{count}} unread room listed',
		Rooms_listed_unread_other: '{{count}} unread rooms listed',
		Rooms_listed_with_mentions_one: '{{count}} room with mentions listed',
		Rooms_listed_with_mentions_other: '{{count}} rooms with mentions listed',
		Rooms_listed_with_drafts_one: '{{count}} room with drafts listed',
		Rooms_listed_with_drafts_other: '{{count}} rooms with drafts listed',
		Room_filter_cleared: 'Filter cleared',
	})
	.build();

type Props = { filter: RoomListFilter | undefined; groups: SidebarRoomListGroup[] };

const everyRoom = [group('Channels', 4), group('Direct_Messages', 3)];

const renderAnnouncement = (initialProps: Props = { filter: undefined, groups: everyRoom }) =>
	renderHook(({ filter, groups }: Props) => useRoomListFilterAnnouncement(filter, groups), { wrapper: appRoot, initialProps });

describe('useRoomListFilterAnnouncement', () => {
	it('says nothing until a filter is pressed', () => {
		const { result, rerender } = renderAnnouncement();

		expect(result.current.announcement).toBe('');

		rerender({ filter: 'unread', groups: [group('Channels', 2)] });
		expect(result.current.announcement).toBe('');
	});

	it('announces how many rooms are left once the list reflects the filter', () => {
		const { result, rerender } = renderAnnouncement();

		act(() => result.current.announceFilter('unread'));
		expect(result.current.announcement).toBe('');

		rerender({ filter: 'unread', groups: [group('Channels', 2), group('Direct_Messages', 1)] });
		expect(result.current.announcement).toBe('3 unread rooms listed');
	});

	it.each([
		['mentions', 1, '1 room with mentions listed'],
		['drafts', 2, '2 rooms with drafts listed'],
		['unread', 0, '0 unread rooms listed'],
	] as const)('words the %s filter keeping %i', (filter, rooms, announcement) => {
		const { result, rerender } = renderAnnouncement();

		act(() => result.current.announceFilter(filter));
		rerender({ filter, groups: rooms ? [group('Channels', rooms)] : [] });

		expect(result.current.announcement).toBe(announcement);
	});

	it('announces that the filter is gone once every room is back', () => {
		const { result, rerender } = renderAnnouncement({ filter: 'drafts', groups: [group('Channels', 1)] });

		act(() => result.current.announceFilter(undefined));
		expect(result.current.announcement).toBe('');

		rerender({ filter: undefined, groups: everyRoom });
		expect(result.current.announcement).toBe('Filter cleared');
	});

	it('announces each press once, however the list changes afterwards', () => {
		const { result, rerender } = renderAnnouncement();

		act(() => result.current.announceFilter('unread'));
		rerender({ filter: 'unread', groups: [group('Channels', 3)] });
		rerender({ filter: 'unread', groups: [group('Channels', 2)] });

		expect(result.current.announcement).toBe('3 unread rooms listed');
	});
});
