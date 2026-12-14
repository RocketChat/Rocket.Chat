import type { SubscriptionWithRoom } from '@rocket.chat/ui-contexts';
import { useUserSubscriptions } from '@rocket.chat/ui-contexts';
import { useMemo } from 'react';

import type { TeamUnreadOptions } from './useSidebarTeams';
import { useSidebarTeams } from './useSidebarTeams';
import { useSortQueryOptions } from '../../../hooks/useSortQueryOptions';
import { useOpenedRoom } from '../../../lib/RoomManager';
import type { GroupUnreadInfo } from '../../lib/unreadRooms';
import { buildUnreadInfo, emptyUnreadInfo, isUnreadRoom } from '../../lib/unreadRooms';

const query = {};

export type TeamSubscriptions = {
	key: string;
	title: string;
	main: SubscriptionWithRoom;
	rooms: SubscriptionWithRoom[];
};

export type SidebarTeam = {
	key: string;
	title: string;
	main: SubscriptionWithRoom;
	rooms: SubscriptionWithRoom[];
	expanded: boolean;
	unreadOptions: TeamUnreadOptions;
	unreadInfo: GroupUnreadInfo;
};

const getRoomTitle = (room: { fname?: string; name?: string }) => room.fname || room.name || '';

export const sortTeams = <T extends { key: string; title: string }>(teams: T[], order: string[]): T[] => {
	const position = new Map(order.map((key, index) => [key, index]));
	const rank = (key: string) => position.get(key) ?? order.length;

	return [...teams].sort((a, b) => rank(a.key) - rank(b.key) || a.title.localeCompare(b.title));
};

export const useTeamSubscriptions = (): TeamSubscriptions[] => {
	const options = useSortQueryOptions();
	const subscriptions = useUserSubscriptions(query, options);
	const { teamsOrder } = useSidebarTeams();

	return useMemo(() => {
		const teams = new Map<string, { main?: SubscriptionWithRoom; rooms: SubscriptionWithRoom[] }>();

		subscriptions.forEach((subscription) => {
			if (!subscription.teamId || (subscription.open === false && !subscription.teamMain)) {
				return;
			}

			const team = teams.get(subscription.teamId) ?? { rooms: [] };

			if (subscription.teamMain) {
				team.main = subscription;
			} else {
				team.rooms.push(subscription);
			}

			teams.set(subscription.teamId, team);
		});

		return sortTeams(
			[...teams.entries()].flatMap(([key, { main, rooms }]) =>
				main && (main.open !== false || rooms.length) ? [{ key, title: getRoomTitle(main), main, rooms }] : [],
			),
			teamsOrder,
		);
	}, [subscriptions, teamsOrder]);
};

const getListedRooms = ({ main, rooms }: TeamSubscriptions) => (main.open === false ? rooms : [main, ...rooms]);

const withUnreadsFirst = (rooms: SubscriptionWithRoom[], { keepUnreadsOnTop }: TeamUnreadOptions) =>
	keepUnreadsOnTop ? [...rooms.filter(isUnreadRoom), ...rooms.filter((room) => !isUnreadRoom(room))] : rooms;

const matchesFilter = (room: { fname?: string; name?: string }, text: string) =>
	[room.fname, room.name].some((name) => name?.toLowerCase().includes(text));

export const useTeamsList = ({
	teams,
	expandedTeams,
	filterText = '',
	teamsUnreads = {},
}: {
	teams: TeamSubscriptions[];
	expandedTeams: string[];
	filterText?: string;
	teamsUnreads?: Record<string, TeamUnreadOptions>;
}): SidebarTeam[] => {
	const openedRoom = useOpenedRoom();

	return useMemo(() => {
		const text = filterText.trim().toLowerCase();

		return teams.flatMap((team) => {
			const { key, title, main, rooms } = team;
			const allRooms = getListedRooms(team);
			const unreadOptions = teamsUnreads[key] ?? {};

			if (text) {
				const matchingRooms = matchesFilter(main, text) ? allRooms : rooms.filter((room) => matchesFilter(room, text));

				return matchingRooms.length
					? [
							{
								key,
								title,
								main,
								rooms: withUnreadsFirst(matchingRooms, unreadOptions),
								expanded: true,
								unreadOptions,
								unreadInfo: emptyUnreadInfo(),
							},
						]
					: [];
			}

			const expanded = expandedTeams.includes(key);
			const isVisibleWhileCollapsed = (room: SubscriptionWithRoom) =>
				room.rid === openedRoom || (Boolean(unreadOptions.showUnreads) && isUnreadRoom(room));
			const visibleRooms = expanded ? allRooms : allRooms.filter(isVisibleWhileCollapsed);

			return [
				{
					key,
					title,
					main,
					rooms: withUnreadsFirst(visibleRooms, unreadOptions),
					expanded,
					unreadOptions,
					unreadInfo: expanded ? emptyUnreadInfo() : buildUnreadInfo(allRooms.filter((room) => !isVisibleWhileCollapsed(room))),
				},
			];
		});
	}, [teams, expandedTeams, filterText, teamsUnreads, openedRoom]);
};

export const useTeamsUnreadInfo = (teams: TeamSubscriptions[]): GroupUnreadInfo =>
	useMemo(() => buildUnreadInfo(teams.flatMap(getListedRooms)), [teams]);
