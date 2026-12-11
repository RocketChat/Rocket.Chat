import { mockAppRoot } from '@rocket.chat/mock-providers';
import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { VideoConfContext } from '@rocket.chat/ui-video-conf';
import { renderHook, waitFor } from '@testing-library/react';

import type { LiftedActivityFilters } from './useLiftedActivityFilters';
import { useRoomList } from './useRoomList';
import type { SidebarRoomListGroup } from './useRoomList';
import { createFakeLicenseInfo, createFakeRoom, createFakeSubscription, createFakeUser } from '../../../tests/mocks/data';

let mockOpenedRoom: string | undefined;

jest.mock('../../lib/RoomManager', () => ({
	useOpenedRoom: () => mockOpenedRoom,
}));

afterEach(() => {
	mockOpenedRoom = undefined;
});

// The hook returns a rich `groups` array; these helpers reproduce the legacy flat views used by the assertions.
const groupsListOf = (groups: SidebarRoomListGroup[]) => groups.map((group) => group.key);
const roomListOf = (groups: SidebarRoomListGroup[]) => groups.flatMap((group) => group.rooms);

const user = createFakeUser({
	active: true,
	roles: ['admin'],
	type: 'user',
});

const emptyUnread = {
	userMentions: 0,
	groupMentions: 0,
	unread: 0,
	tunread: undefined,
	tunreadUser: undefined,
	tunreadGroup: undefined,
	alert: false,
};

const unreadChannels = [
	{ ...createFakeSubscription({ t: 'c', tunread: ['1'] }), ...createFakeRoom({ t: 'c' }) },
	{ ...createFakeSubscription({ t: 'c', tunread: ['1'] }), ...createFakeRoom({ t: 'c' }) },
	{ ...createFakeSubscription({ t: 'c', tunreadUser: ['1'] }), ...createFakeRoom({ t: 'c' }) },
	{ ...createFakeSubscription({ t: 'c', tunreadUser: ['1'] }), ...createFakeRoom({ t: 'c' }) },
];

const favoriteRooms = [
	{ ...createFakeSubscription({ t: 'c', f: true, ...emptyUnread }), ...createFakeRoom({ t: 'c' }) },
	{ ...createFakeSubscription({ t: 'c', f: true, ...emptyUnread }), ...createFakeRoom({ t: 'c' }) },
	{ ...createFakeSubscription({ t: 'c', f: true, ...emptyUnread }), ...createFakeRoom({ t: 'c' }) },
];

const teams = [
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ teamMain: true }) },
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ teamMain: true }) },
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ teamMain: true }) },
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ teamMain: true }) },
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ teamMain: true }) },
];

const discussionRooms = [
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ prid: '123' }) },
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ prid: '124' }) },
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ prid: '125' }) },
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ prid: '126' }) },
	{ ...createFakeSubscription({ ...emptyUnread }), ...createFakeRoom({ prid: '127' }) },
];

const directRooms = [
	{ ...createFakeSubscription({ t: 'd', ...emptyUnread }), ...createFakeRoom({ t: 'd' }) },
	{ ...createFakeSubscription({ t: 'd', ...emptyUnread }), ...createFakeRoom({ t: 'd' }) },
	{ ...createFakeSubscription({ t: 'd', ...emptyUnread }), ...createFakeRoom({ t: 'd' }) },
	{ ...createFakeSubscription({ t: 'd', ...emptyUnread }), ...createFakeRoom({ t: 'd' }) },
];

const fakeRooms = [...unreadChannels, ...favoriteRooms, ...teams, ...discussionRooms, ...directRooms];

const emptyArr: any[] = [];

const getWrapperSettings = ({
	sidebarGroupByType = false,
	sidebarShowFavorites = true,
	sidebarShowUnread = false,
	isDiscussionEnabled = false,
	fakeRoom = undefined,
	rooms = fakeRooms as unknown as SubscriptionWithRoom[],
	sidebarCategories = [],
	isEnterprise = false,
}: {
	sidebarGroupByType?: boolean;
	sidebarShowFavorites?: boolean;
	sidebarShowUnread?: boolean;
	isDiscussionEnabled?: boolean;
	fakeRoom?: SubscriptionWithRoom;
	rooms?: SubscriptionWithRoom[];
	sidebarCategories?: {
		_id: string;
		name?: string;
		default?: boolean;
		showUnreads?: boolean;
		keepUnreadsOnTop?: boolean;
		activityFilterHours?: number;
	}[];
	/** The activity filter still needs a license, unlike the categories; it resolves asynchronously from the mock endpoint. */
	isEnterprise?: boolean;
}) => {
	const root = mockAppRoot()
		.wrap((children) => (
			<VideoConfContext.Provider
				value={
					{
						queryIncomingCalls: () => [() => () => undefined, () => emptyArr],
					} as any
				}
			>
				{children}
			</VideoConfContext.Provider>
		))
		.withUser(user)
		.withSubscriptions([...rooms, fakeRoom && fakeRoom].filter(Boolean) as unknown as SubscriptionWithRoom[])
		.withUserPreference('sidebarGroupByType', sidebarGroupByType)
		.withUserPreference('sidebarShowFavorites', sidebarShowFavorites)
		.withUserPreference('sidebarShowUnread', sidebarShowUnread)
		.withUserPreference('sidebarCategories', sidebarCategories)
		.withSetting('Discussion_enabled', isDiscussionEnabled);

	if (isEnterprise) {
		root.withEndpoint('GET', '/v1/licenses.info', () => ({
			license: createFakeLicenseInfo({ hasValidLicense: true }),
		}));
	}

	return root;
};

it('should return roomList, groupsCount and groupsList', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({}).build(),
	});

	expect(roomListOf(result.current.groups)).toBeDefined();
	expect(groupsListOf(result.current.groups)).toBeDefined();
	expect(result.current.groupsCount).toBeDefined();
});

it('should return groupsCount with the correct count', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		// Hide custom categories and Favorites so every room folds into a single "Conversations" group.
		wrapper: getWrapperSettings({ sidebarShowFavorites: false }).build(),
	});

	const { groupsCount } = result.current;
	const roomList = roomListOf(result.current.groups);

	expect(groupsCount).toContain(fakeRooms.length);
	expect(groupsCount).not.toContain(fakeRooms.length + 5);
	expect(groupsCount.reduce((a, b) => a + b, 0)).toBe(fakeRooms.length);
	expect(groupsCount.reduce((a, b) => a + b, 0)).toEqual(roomList.length);
});

it('should return roomList with the subscribed rooms and the correct length', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({}).build(),
	});

	const roomList = roomListOf(result.current.groups);
	expect(roomList).toContain(fakeRooms[0]);
	expect(roomList).toHaveLength(fakeRooms.length);
});

it('should return groupsList with "Conversations" if preference sidebarGroupByType is not enabled', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		// Hide custom categories and Favorites so the only group is "Conversations".
		wrapper: getWrapperSettings({ sidebarShowFavorites: false }).build(),
	});

	const groupsList = groupsListOf(result.current.groups);
	expect(groupsList).toContain('Conversations');
	expect(groupsList).toHaveLength(1);
});

it('should return groupsList with "Teams" if sidebarGroupByType is enabled and roomList has teams', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ sidebarGroupByType: true }).build(),
	});

	const groupsList = groupsListOf(result.current.groups);
	const teamsIndex = groupsList.indexOf('Teams');
	expect(groupsList).toContain('Teams');
	expect(result.current.groupsCount[teamsIndex]).toEqual(teams.length);
});

it('should group favorites into a "Favorites" group when sidebarShowFavorites is on', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ sidebarShowFavorites: true, sidebarGroupByType: true }).build(),
	});

	const groupsList = groupsListOf(result.current.groups);
	const favoritesIndex = groupsList.indexOf('Favorites');
	expect(groupsList).toContain('Favorites');
	expect(result.current.groupsCount[favoritesIndex]).toEqual(favoriteRooms.length);
});

it('should not group favorites when sidebarShowFavorites is off', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ sidebarShowFavorites: false, sidebarGroupByType: true }).build(),
	});
	expect(groupsListOf(result.current.groups)).not.toContain('Favorites');
});

it('should group unread rooms into an "Unread" group when sidebarShowUnread is on', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ sidebarShowUnread: true, sidebarGroupByType: true }).build(),
	});

	const groupsList = groupsListOf(result.current.groups);
	const unreadIndex = groupsList.indexOf('Unread');
	expect(groupsList).toContain('Unread');
	// The four seeded unread channels are pulled into the Unread group.
	expect(result.current.groupsCount[unreadIndex]).toEqual(unreadChannels.length);
});

it('should not group unread rooms when sidebarShowUnread is off', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ sidebarShowUnread: false, sidebarGroupByType: true }).build(),
	});
	expect(groupsListOf(result.current.groups)).not.toContain('Unread');
});

it('should return groupsList with "Discussions" if isDiscussionEnabled is enabled', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ isDiscussionEnabled: true, sidebarGroupByType: true }).build(),
	});

	const groupsList = groupsListOf(result.current.groups);
	const discussionIndex = groupsList.indexOf('Discussions');
	expect(groupsList).toContain('Discussions');
	expect(result.current.groupsCount[discussionIndex]).toEqual(discussionRooms.length);
});

it('should return groupsList without "Discussions" if isDiscussionEnabled is disabled', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ isDiscussionEnabled: false, sidebarGroupByType: true }).build(),
	});
	expect(groupsListOf(result.current.groups)).not.toContain('Discussions');
});

it('should remove corresponding items from roomList and return groupCount 0 when group is collapsed and "Show unreads" is off', async () => {
	// "Show unreads" for Channels defaults to false — no preference entry needed.
	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Channels'] }), {
		wrapper: getWrapperSettings({ sidebarGroupByType: true }).build(),
	});
	await waitFor(() => {
		const groupsList = groupsListOf(result.current.groups);
		const roomList = roomListOf(result.current.groups);
		const channelsIndex = groupsList.indexOf('Channels');
		expect(result.current.groupsCount[channelsIndex]).toEqual(0);
		expect(roomList.length).toEqual(result.current.groupsCount.reduce((a, b) => a + b, 0));
	});
});

it('should keep the opened room visible when its group is collapsed', async () => {
	// Every seeded DM is read, so without this behaviour collapsing "Direct_Messages" would hide all of them.
	mockOpenedRoom = directRooms[0].rid;
	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Direct_Messages'] }), {
		wrapper: getWrapperSettings({ sidebarGroupByType: true }).build(),
	});

	const groupsList = groupsListOf(result.current.groups);
	const directIndex = groupsList.indexOf('Direct_Messages');
	expect(result.current.groupsCount[directIndex]).toEqual(1);
	expect(result.current.groups[directIndex].rooms).toEqual([directRooms[0]]);
});

it('should not count the opened room in the header badge of its collapsed group', async () => {
	// The opened room stays visible with its own counters, so the collapsed header must not count it again.
	mockOpenedRoom = unreadChannels[0].rid;
	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Channels'] }), {
		wrapper: getWrapperSettings({ sidebarGroupByType: true }).build(),
	});

	const groupsList = groupsListOf(result.current.groups);
	const channelsIndex = groupsList.indexOf('Channels');
	const hiddenChannels = unreadChannels.slice(1);
	const { unreadInfo } = result.current.groups[channelsIndex];

	expect(result.current.groups[channelsIndex].rooms).toEqual([unreadChannels[0]]);
	expect(unreadInfo.tunread).toEqual(hiddenChannels.flatMap((room) => room.tunread || []));
	expect(unreadInfo.tunreadUser).toEqual(hiddenChannels.flatMap((room) => room.tunreadUser || []));
	expect(unreadInfo.unread).toEqual(hiddenChannels.reduce((acc, room) => acc + room.unread, 0));
});

it('should not duplicate the opened room when a collapsed group already shows it as unread', async () => {
	mockOpenedRoom = unreadChannels[0].rid;
	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Channels'] }), {
		wrapper: getWrapperSettings({
			sidebarGroupByType: true,
			sidebarCategories: [{ _id: 'Channels', name: 'Channels', default: true, showUnreads: true }],
		}).build(),
	});

	await waitFor(() => {
		const groupsList = groupsListOf(result.current.groups);
		const channelsIndex = groupsList.indexOf('Channels');
		expect(result.current.groupsCount[channelsIndex]).toEqual(unreadChannels.length);
	});
});

it('should keep unread rooms visible (and show no header badge) when a group is collapsed and "Show unreads" is on', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Channels'] }), {
		wrapper: getWrapperSettings({
			sidebarGroupByType: true,
			sidebarCategories: [{ _id: 'Channels', name: 'Channels', default: true, showUnreads: true }],
		}).build(),
	});
	await waitFor(() => {
		const groupsList = groupsListOf(result.current.groups);
		const channelsIndex = groupsList.indexOf('Channels');
		// All 4 seeded channels are unread, so they stay visible despite the group being collapsed.
		expect(result.current.groupsCount[channelsIndex]).toEqual(unreadChannels.length);
		// With unreads visible, the header total badge is suppressed.
		expect(result.current.groups[channelsIndex].unreadInfo.unread).toEqual(0);
		expect(result.current.groups[channelsIndex].unreadInfo.tunread).toEqual([]);
	});
});

it('should ignore a "Show unreads" flag stored for the Unread group, which has no menu to turn it off', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Unread'] }), {
		wrapper: getWrapperSettings({
			sidebarGroupByType: true,
			sidebarShowUnread: true,
			sidebarCategories: [
				{ _id: 'Channels', name: 'Channels', default: true, showUnreads: true },
				{ _id: 'Unread', name: 'Unread', default: true, showUnreads: true },
			],
		}).build(),
	});

	const groupByKey = (key: string) => result.current.groups[groupsListOf(result.current.groups).indexOf(key)];

	await waitFor(() => expect(groupByKey('Channels').showUnreads).toBe(true));

	expect(groupByKey('Unread').showUnreads).toBe(false);
	// Collapsing the group hides its rooms and falls back to the header badge, as it would without the flag.
	expect(result.current.groupsCount[groupsListOf(result.current.groups).indexOf('Unread')]).toEqual(0);
	expect(groupByKey('Unread').unreadInfo.unread).toBeGreaterThan(0);
});

it('should ignore a "Show unreads" flag stored for the Unread group as a custom category', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Unread'] }), {
		wrapper: getWrapperSettings({
			sidebarGroupByType: true,
			sidebarShowUnread: true,
			// An entry without `default` is read as a custom category, which no longer buys the Unread group
			// the options its own entry cannot hold.
			sidebarCategories: [
				{ _id: 'Channels', name: 'Channels', default: true, showUnreads: true },
				{ _id: 'Unread', name: 'Unread', showUnreads: true },
			],
		}).build(),
	});

	const groupByKey = (key: string) => result.current.groups[groupsListOf(result.current.groups).indexOf(key)];

	await waitFor(() => expect(groupByKey('Channels').showUnreads).toBe(true));

	expect(groupByKey('Unread').showUnreads).toBe(false);
	expect(result.current.groupsCount[groupsListOf(result.current.groups).indexOf('Unread')]).toEqual(0);
});

it('should always return groupsCount and groupsList with the same length', async () => {
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ sidebarGroupByType: true }).build(),
	});
	expect(result.current.groupsCount.length).toEqual(groupsListOf(result.current.groups).length);
});

it('should keep empty system categories visible (dimmed)', async () => {
	// Only a single DM exists, so with group-by-type on "Channels"/"Teams" have no rooms — but must still render.
	const onlyDirect = [
		{ ...createFakeSubscription({ t: 'd', ...emptyUnread }), ...createFakeRoom({ t: 'd' }) },
	] as unknown as SubscriptionWithRoom[];
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ rooms: onlyDirect, sidebarGroupByType: true }).build(),
	});
	await waitFor(() => expect(groupsListOf(result.current.groups)).toContain('Channels'));
	const groupsList = groupsListOf(result.current.groups);
	expect(groupsList).toContain('Direct_Messages');
	expect(result.current.groups[groupsList.indexOf('Channels')].empty).toBe(true);
	expect(result.current.groups[groupsList.indexOf('Direct_Messages')].empty).toBe(false);
});

it('should keep the Favorites category visible when it is empty', async () => {
	const onlyDirect = [
		{ ...createFakeSubscription({ t: 'd', ...emptyUnread }), ...createFakeRoom({ t: 'd' }) },
	] as unknown as SubscriptionWithRoom[];
	const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
		wrapper: getWrapperSettings({ rooms: onlyDirect, sidebarGroupByType: true, sidebarShowFavorites: true }).build(),
	});
	await waitFor(() => expect(groupsListOf(result.current.groups)).toContain('Favorites'));
	const groupsList = groupsListOf(result.current.groups);
	expect(result.current.groups[groupsList.indexOf('Favorites')].empty).toBe(true);
});

it('should accumulate unread data into `groupedUnreadInfo` when group is collapsed and "Show unreads" is off', async () => {
	// The header total badge only accumulates when unreads are hidden, i.e. "Show unreads" off for the group.
	// Channels defaults to showUnreads=false — no preference entry needed.
	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Channels'] }), {
		wrapper: getWrapperSettings({ sidebarGroupByType: true }).build(),
	});

	await waitFor(() => {
		const groupsList = groupsListOf(result.current.groups);
		const channelsIndex = groupsList.indexOf('Channels');
		const { groupMentions, unread, userMentions, tunread, tunreadUser } = result.current.groups[channelsIndex].unreadInfo;

		expect(groupMentions).toEqual(unreadChannels.reduce((acc, cv) => acc + cv.groupMentions, 0));
		expect(unread).toEqual(unreadChannels.reduce((acc, cv) => acc + cv.unread, 0));
		expect(userMentions).toEqual(unreadChannels.reduce((acc, cv) => acc + cv.userMentions, 0));
		expect(tunread).toEqual(unreadChannels.reduce((acc, cv) => [...acc, ...(cv.tunread || [])], [] as string[]));
		expect(tunreadUser).toEqual(unreadChannels.reduce((acc, cv) => [...acc, ...(cv.tunreadUser || [])], [] as string[]));
	});
});

/**
 * The sidebar's own group for a call that is ringing. With the call window it goes away — a ringing call is
 * listed with the ones already running, behind the navbar button — so it has to still be here without it.
 */
describe('the Incoming calls group', () => {
	const ringingRoom = { ...createFakeSubscription({ t: 'd' }), ...createFakeRoom({ t: 'd' }) } as unknown as SubscriptionWithRoom;

	// Stable: `useSyncExternalStore` compares snapshots by identity, and a fresh array per read never settles.
	const ringingCalls = [{ callId: 'a-call', uid: 'caller', rid: ringingRoom.rid }];

	const renderWithRingingCall = (conferenceWindowEnabled: boolean) =>
		renderHook(() => useRoomList({ collapsedGroups: [] }), {
			wrapper: mockAppRoot()
				.wrap((children) => (
					<VideoConfContext.Provider
						value={
							{
								queryIncomingCalls: () => [() => () => undefined, () => ringingCalls],
								conferenceWindowEnabled,
							} as any
						}
					>
						{children}
					</VideoConfContext.Provider>
				))
				.withUser(user)
				.withSubscriptions([ringingRoom])
				.withSetting('VideoConf_Conference_Window_Enabled', conferenceWindowEnabled)
				.build(),
		});

	it('is listed for a ringing call without the call window', () => {
		const { result } = renderWithRingingCall(false);

		expect(groupsListOf(result.current.groups)).toContain('Incoming_Calls');
	});

	// An empty dynamic group is left out of the list, so gating the categorisation is what removes the group.
	it('is gone once the calls are listed elsewhere', () => {
		const { result } = renderWithRingingCall(true);

		expect(groupsListOf(result.current.groups)).not.toContain('Incoming_Calls');
	});

	// The room itself must not go missing with the group: it belongs to whichever group it would otherwise be in.
	it('leaves the ringing room in the list either way', () => {
		expect(roomListOf(renderWithRingingCall(false).result.current.groups)).toHaveLength(1);
		expect(roomListOf(renderWithRingingCall(true).result.current.groups)).toHaveLength(1);
	});
});

describe('the activity filter', () => {
	const HOUR = 60 * 60 * 1000;
	const DAY = 24 * HOUR;

	const channel = (name: string, lm: Date, unread = 0) =>
		({
			...createFakeSubscription({ t: 'c', name, ...emptyUnread, unread, lm }),
			...createFakeRoom({ t: 'c' }),
		}) as unknown as SubscriptionWithRoom;

	const recentRead = channel('recent-read', new Date(Date.now() - HOUR));
	const quietRead = channel('quiet-read', new Date(Date.now() - 3 * DAY));
	const quietUnread = channel('quiet-unread', new Date(Date.now() - 3 * DAY), 2);
	const dormantRead = channel('dormant-read', new Date(Date.now() - 40 * DAY));

	const channels = [recentRead, quietRead, quietUnread, dormantRead];

	afterEach(() => jest.restoreAllMocks());

	const renderChannels = ({
		activityFilterHours,
		collapsedGroups = [],
		liftedFilters,
		isEnterprise = true,
	}: {
		activityFilterHours: number;
		collapsedGroups?: string[];
		liftedFilters?: LiftedActivityFilters;
		isEnterprise?: boolean;
	}) =>
		renderHook(() => useRoomList({ collapsedGroups, liftedFilters }), {
			wrapper: getWrapperSettings({
				rooms: channels,
				sidebarGroupByType: true,
				isEnterprise,
				sidebarCategories: [{ _id: 'Channels', name: 'Channels', default: true, activityFilterHours }],
			}).build(),
		});

	const channelsGroupOf = (groups: SidebarRoomListGroup[]) => groups.find((group) => group.key === 'Channels');
	// Sorted, so the assertions do not depend on the sidebar sort preference.
	const namesOf = (group?: SidebarRoomListGroup) => group?.rooms.map((room) => room.name).sort();

	it('hides read rooms with no activity inside the window, keeping unread ones', async () => {
		const { result } = renderChannels({ activityFilterHours: 24 });

		await waitFor(() => expect(channelsGroupOf(result.current.groups)?.activityFilterHours).toBe(24));
		const group = channelsGroupOf(result.current.groups);
		expect(namesOf(group)).toEqual(['quiet-unread', 'recent-read']);
		expect(group?.inactiveCount).toBe(2);
	});

	it('widens with the window', async () => {
		const { result } = renderChannels({ activityFilterHours: 24 * 7 });

		await waitFor(() => expect(channelsGroupOf(result.current.groups)?.activityFilterHours).toBe(24 * 7));
		const group = channelsGroupOf(result.current.groups);
		expect(namesOf(group)).toEqual(['quiet-read', 'quiet-unread', 'recent-read']);
		expect(group?.inactiveCount).toBe(1);
	});

	it('lists every room while the group is showing its inactive ones, still counting them', async () => {
		const { result } = renderChannels({ activityFilterHours: 24, liftedFilters: { Channels: 24 } });

		await waitFor(() => expect(channelsGroupOf(result.current.groups)?.activityFilterHours).toBe(24));
		const group = channelsGroupOf(result.current.groups);
		expect(namesOf(group)).toHaveLength(channels.length);
		expect(group?.inactiveCount).toBe(2);
		expect(group?.showingInactive).toBe(true);
	});

	it('applies a newly chosen window even though the previous one was lifted', async () => {
		const { result } = renderChannels({ activityFilterHours: 24 * 7, liftedFilters: { Channels: 24 } });

		await waitFor(() => expect(channelsGroupOf(result.current.groups)?.activityFilterHours).toBe(24 * 7));
		const group = channelsGroupOf(result.current.groups);
		expect(group?.showingInactive).toBe(false);
		expect(namesOf(group)).toEqual(['quiet-read', 'quiet-unread', 'recent-read']);
	});

	it('keeps a room whose last activity is exactly on the cutoff', async () => {
		const now = Date.now();
		jest.spyOn(Date, 'now').mockReturnValue(now);
		const onTheCutoff = channel('on-the-cutoff', new Date(now - 24 * HOUR));
		const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
			wrapper: getWrapperSettings({
				rooms: [onTheCutoff, dormantRead],
				sidebarGroupByType: true,
				isEnterprise: true,
				sidebarCategories: [{ _id: 'Channels', name: 'Channels', default: true, activityFilterHours: 24 }],
			}).build(),
		});

		await waitFor(() => expect(channelsGroupOf(result.current.groups)?.activityFilterHours).toBe(24));
		expect(namesOf(channelsGroupOf(result.current.groups))).toEqual(['on-the-cutoff']);
	});

	it('keeps the open room listed even when it is inactive', async () => {
		mockOpenedRoom = quietRead.rid;
		const { result } = renderChannels({ activityFilterHours: 24 });

		await waitFor(() => expect(channelsGroupOf(result.current.groups)?.activityFilterHours).toBe(24));
		const group = channelsGroupOf(result.current.groups);
		expect(namesOf(group)).toEqual(['quiet-read', 'quiet-unread', 'recent-read']);
		expect(group?.inactiveCount).toBe(1);
	});

	it('leaves a collapsed group to its own rules', async () => {
		mockOpenedRoom = dormantRead.rid;
		const { result } = renderChannels({ activityFilterHours: 24, collapsedGroups: ['Channels'] });

		await waitFor(() => expect(channelsGroupOf(result.current.groups)?.activityFilterHours).toBe(24));
		const group = channelsGroupOf(result.current.groups);
		expect(namesOf(group)).toEqual(['dormant-read']);
		// Still counted, so the announcement can say what the filter hides once the group is expanded.
		expect(group?.inactiveCount).toBe(1);
	});

	it('judges a room with no activity date by when the user last read, saw or joined it', async () => {
		const undated = (name: string, dates: { lr?: Date; ls?: Date; ts?: Date }) =>
			({
				...createFakeSubscription({ t: 'd', name, ...emptyUnread, lm: undefined, lr: undefined, ls: undefined, ts: undefined, ...dates }),
				...createFakeRoom({ t: 'd' }),
			}) as unknown as SubscriptionWithRoom;

		const rooms = [
			undated('seen-long-ago', { ls: new Date(Date.now() - 400 * DAY) }),
			undated('read-recently', { ls: new Date(Date.now() - 400 * DAY), lr: new Date(Date.now() - HOUR) }),
			undated('no-dates-at-all', {}),
		];

		const { result } = renderHook(() => useRoomList({ collapsedGroups: [] }), {
			wrapper: getWrapperSettings({
				rooms,
				sidebarGroupByType: true,
				isEnterprise: true,
				sidebarCategories: [{ _id: 'Direct_Messages', name: 'Direct_Messages', default: true, activityFilterHours: 24 * 30 }],
			}).build(),
		});

		const directGroupOf = () => result.current.groups.find((group) => group.key === 'Direct_Messages');
		await waitFor(() => expect(directGroupOf()?.activityFilterHours).toBe(24 * 30));
		expect(namesOf(directGroupOf())).toEqual(['no-dates-at-all', 'read-recently']);
		expect(directGroupOf()?.inactiveCount).toBe(1);
	});

	it('does nothing without the license module', () => {
		const { result } = renderChannels({ activityFilterHours: 24, isEnterprise: false });

		const group = channelsGroupOf(result.current.groups);
		expect(group?.activityFilterHours).toBeUndefined();
		expect(namesOf(group)).toHaveLength(channels.length);
		expect(group?.inactiveCount).toBe(0);
	});
});

it('should list only the rooms whose name matches the filter, expanding collapsed groups and leaving out groups without a match', async () => {
	const namedRoom = (t: 'c' | 'd', name: string, fname = name) =>
		({
			...createFakeSubscription({ t, name, fname, ...emptyUnread }),
			...createFakeRoom({ t, name, fname }),
		}) as unknown as SubscriptionWithRoom;
	const supportChannel = namedRoom('c', 'support');
	const supportDirect = namedRoom('d', 'u1', 'Support Bot');
	const supportByUsername = namedRoom('d', 'sup.agent', 'Agent');
	const wrapper = getWrapperSettings({
		sidebarGroupByType: true,
		isDiscussionEnabled: true,
		rooms: [supportChannel, namedRoom('c', 'general'), supportDirect, supportByUsername],
	}).build();

	const { result } = renderHook(() => useRoomList({ collapsedGroups: ['Channels'], filterText: ' SUP ' }), { wrapper });

	await waitFor(() => expect(result.current.groupKeys).toContain('Discussions'));
	expect(result.current.filtering).toBe(true);
	expect(groupsListOf(result.current.groups)).toEqual(['Channels', 'Direct_Messages']);
	expect(result.current.groups.map((group) => group.collapsed)).toEqual([false, false]);
	expect(roomListOf(result.current.groups)).toEqual([supportChannel, supportDirect, supportByUsername]);
});

describe('the room list filters', () => {
	const DAY = 24 * 60 * 60 * 1000;

	const room = (t: 'c' | 'd', name: string, overrides: Partial<SubscriptionWithRoom> = {}) =>
		({
			...createFakeSubscription({ t, name, fname: name, ...emptyUnread, lm: new Date(), ...overrides }),
			...createFakeRoom({ t, name, fname: name }),
		}) as unknown as SubscriptionWithRoom;

	const unreadChannel = room('c', 'unread-channel', { unread: 2 });
	const mentionChannel = room('c', 'mention-channel', { unread: 1, userMentions: 1 });
	const everyoneChannel = room('c', 'everyone-channel', { unread: 1, groupMentions: 1 });
	const threadMentionDirect = room('d', 'thread-mention-direct', { tunread: ['t1'], tunreadUser: ['t1'] });
	const draftDirect = room('d', 'draft-direct', { draft: 'hello' });
	// Dormant long enough for any activity filter to leave it out.
	const threadDraftChannel = room('c', 'thread-draft-channel', { threadDrafts: { t1: 'reply' }, lm: new Date(Date.now() - 40 * DAY) });
	const quietChannel = room('c', 'quiet-channel');
	const quietDirect = room('d', 'quiet-direct');

	const rooms = [
		unreadChannel,
		mentionChannel,
		everyoneChannel,
		threadMentionDirect,
		draftDirect,
		threadDraftChannel,
		quietChannel,
		quietDirect,
	];

	const renderFiltered = (
		options: Parameters<typeof useRoomList>[0],
		settings: Parameters<typeof getWrapperSettings>[0] = {},
	): ReturnType<typeof renderHook<ReturnType<typeof useRoomList>, unknown>> =>
		renderHook(() => useRoomList({ collapsedGroups: [], ...options }), {
			wrapper: getWrapperSettings({ sidebarGroupByType: true, isDiscussionEnabled: true, rooms, ...settings }).build(),
		});

	// Sorted, so the assertions do not depend on the sidebar sort preference.
	const namesOf = (groups: SidebarRoomListGroup[], key: string) =>
		groups
			.find((group) => group.key === key)
			?.rooms.map((listed) => listed.name)
			.sort();

	// The groups settle a moment after the options change; "Discussions" tells the preferences have arrived.
	const settled = async (result: { current: ReturnType<typeof useRoomList> }, filter?: 'unread' | 'mentions' | 'drafts') =>
		waitFor(() => {
			expect(result.current.groupKeys).toContain('Discussions');
			expect(result.current.filter).toBe(filter);
		});

	it('lists every room and counts what each filter would keep while none is on', async () => {
		const { result } = renderFiltered({});

		await settled(result);
		expect(result.current.filtering).toBe(false);
		expect(roomListOf(result.current.groups)).toHaveLength(rooms.length);
		expect(result.current.filterCounts).toEqual({ unread: 4, mentions: 2, drafts: 2 });
	});

	it('lists only the unread rooms, leaving out the groups without one', async () => {
		const { result } = renderFiltered({ filter: 'unread' });

		await settled(result, 'unread');
		expect(result.current.filtering).toBe(true);
		expect(groupsListOf(result.current.groups)).toEqual(['Channels', 'Direct_Messages']);
		expect(namesOf(result.current.groups, 'Channels')).toEqual(['everyone-channel', 'mention-channel', 'unread-channel']);
		expect(namesOf(result.current.groups, 'Direct_Messages')).toEqual(['thread-mention-direct']);
	});

	it('lists only the rooms that mention the user by name, in the room or in a thread', async () => {
		const { result } = renderFiltered({ filter: 'mentions' });

		await settled(result, 'mentions');
		expect(namesOf(result.current.groups, 'Channels')).toEqual(['mention-channel']);
		expect(namesOf(result.current.groups, 'Direct_Messages')).toEqual(['thread-mention-direct']);
	});

	it('lists only the rooms holding a draft, their own or a thread’s', async () => {
		const { result } = renderFiltered({ filter: 'drafts' });

		await settled(result, 'drafts');
		expect(namesOf(result.current.groups, 'Channels')).toEqual(['thread-draft-channel']);
		expect(namesOf(result.current.groups, 'Direct_Messages')).toEqual(['draft-direct']);
	});

	it('keeps counting what the other filters hold while one is on', async () => {
		const { result } = renderFiltered({ filter: 'drafts' });

		await settled(result, 'drafts');
		expect(result.current.filterCounts).toEqual({ unread: 4, mentions: 2, drafts: 2 });
	});

	it('expands collapsed groups, as a search does', async () => {
		const { result } = renderFiltered({ filter: 'unread', collapsedGroups: ['Channels', 'Direct_Messages'] });

		await settled(result, 'unread');
		expect(result.current.groups.map((group) => group.collapsed)).toEqual([false, false]);
		expect(roomListOf(result.current.groups)).toHaveLength(4);
	});

	it('lifts the activity filter, so a draft in a dormant room is still found', async () => {
		const settings = {
			isEnterprise: true,
			sidebarCategories: [{ _id: 'Channels', name: 'Channels', default: true, activityFilterHours: 24 }],
		};
		const { result, rerender } = renderHook(({ filter }: { filter?: 'drafts' }) => useRoomList({ collapsedGroups: [], filter }), {
			wrapper: getWrapperSettings({ sidebarGroupByType: true, isDiscussionEnabled: true, rooms, ...settings }).build(),
			initialProps: {},
		});

		const channelsOf = () => result.current.groups.find((group) => group.key === 'Channels');

		await waitFor(() => expect(channelsOf()?.activityFilterHours).toBe(24));
		expect(namesOf(result.current.groups, 'Channels')).not.toContain('thread-draft-channel');

		rerender({ filter: 'drafts' });

		await settled(result, 'drafts');
		expect(channelsOf()?.activityFilterHours).toBeUndefined();
		expect(namesOf(result.current.groups, 'Channels')).toEqual(['thread-draft-channel']);
	});

	it('narrows a search by name further', async () => {
		const { result } = renderFiltered({ filter: 'unread', filterText: 'mention' });

		await settled(result, 'unread');
		expect(roomListOf(result.current.groups).map((listed) => listed.name)).toEqual(['mention-channel', 'thread-mention-direct']);
		// The counts follow the search, so a pill never promises more than pressing it would list.
		expect(result.current.filterCounts).toEqual({ unread: 2, mentions: 2, drafts: 0 });
	});

	it('lists nothing at all when no room matches', async () => {
		const { result } = renderFiltered({ filter: 'mentions' }, { rooms: [quietChannel, quietDirect] });

		await settled(result, 'mentions');
		expect(result.current.groups).toEqual([]);
		expect(result.current.filterCounts).toEqual({ unread: 0, mentions: 0, drafts: 0 });
	});
});
