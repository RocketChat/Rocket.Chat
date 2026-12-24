import { Team } from '@rocket.chat/core-services';
import { UserStatus } from '@rocket.chat/core-typings';
import type { AtLeast, IRoom, ITeam, IUser, RoomType, SpotlightUser } from '@rocket.chat/core-typings';
import { readSecondaryPreferred, Rooms, Subscriptions as SubscriptionsRaw, Users } from '@rocket.chat/models';
import { escapeRegExp } from '@rocket.chat/tools';
import type { Filter } from 'mongodb';

import { trim } from '../../lib/utils/stringUtils';
import { settings } from '../settings';
import { canAccessRoomAsync, roomAccessAttributes } from './authorization';
import { hasPermissionAsync, hasAllPermissionAsync } from './authorization/hasPermission';
import { roomCoordinator } from './rooms/roomCoordinator';

type UserId = string | null | undefined;
type SearchResult = AtLeast<SpotlightUser, '_id'> & { outside?: boolean; isTeam?: boolean };
function getUserOptions() {
	return {
		limit: settings.get<number>('Number_of_users_autocomplete_suggestions'),
		projection: {
			username: 1,
			nickname: 1,
			name: 1,
			status: 1,
			statusText: 1,
			avatarETag: 1,
		},
		sort: {
			[settings.get('UI_Use_Real_Name') ? 'name' : 'username']: 1 as const,
		},
		readPreference: readSecondaryPreferred(),
	};
}
type SearchParams = {
	text: string;
	rid?: string;
	usernames: string[];
	users: SearchResult[];
	options: ReturnType<typeof getUserOptions>;
	insiderExtraQuery: Filter<IUser>[];
	canListOutsiders: boolean;
	mentions?: boolean;
};
export class Spotlight {
	async fetchRooms<T extends Pick<IRoom, 'lastMessage'>>(userId: UserId, rooms: T[]) {
		if (!settings.get('Store_Last_Message') || (userId && (await hasPermissionAsync(userId, 'preview-c-room')))) {
			return rooms;
		}

		return rooms.map((room) => {
			delete room.lastMessage;
			return room;
		});
	}

	async searchRooms({ userId, text, includeFederatedRooms = false }: { userId: UserId; text: string; includeFederatedRooms?: boolean }) {
		const regex = new RegExp(trim(escapeRegExp(text)), 'i');

		const roomOptions = {
			limit: 5,
			projection: {
				t: 1,
				name: 1,
				fname: 1,
				teamMain: 1,
				joinCodeRequired: 1,
				lastMessage: 1,
				federated: true,
				prid: 1,
			},
			sort: {
				name: 1 as const,
			},
			readPreference: readSecondaryPreferred(),
		};

		if (userId == null) {
			if (!settings.get('Accounts_AllowAnonymousRead')) {
				return [];
			}

			return this.fetchRooms(userId, await Rooms.findByNameAndTypeNotDefault(regex, 'c', roomOptions, includeFederatedRooms).toArray());
		}

		if (!(await hasAllPermissionAsync(userId, ['view-outside-room', 'view-c-room']))) {
			return [];
		}

		const searchableRoomTypeIds = roomCoordinator
			.searchableRoomTypes()
			.filter((id): id is RoomType => id === 'c' || id === 'p' || id === 'd' || id === 'l');

		const subscriptions = await SubscriptionsRaw.findByUserIdAndTypes(userId, searchableRoomTypeIds, {
			projection: { rid: 1 },
			readPreference: roomOptions.readPreference,
		}).toArray();

		const roomIds = subscriptions.map((s) => s.rid);

		return this.fetchRooms(
			userId,
			await Rooms.findByNameOrFNameAndTypesNotInIds(regex, searchableRoomTypeIds, roomIds, roomOptions, includeFederatedRooms).toArray(),
		);
	}

	mapOutsiders(u: SearchResult) {
		return { ...u, outside: true };
	}

	processLimitAndUsernames(options: SearchParams['options'], usernames: string[], users: SearchResult[]) {
		// Reduce the results from the limit for the next query
		options.limit -= users.length;

		// If the limit was reached, return
		if (options.limit <= 0) {
			return users;
		}

		// Prevent the next query to get the same users
		usernames.push(...users.map((u) => u.username).filter((u): u is string => u !== undefined && !usernames.includes(u)));
	}

	async _searchInsiderUsers({ rid, text, usernames, options, users, insiderExtraQuery }: SearchParams) {
		// Get insiders first
		if (rid) {
			const searchFields = settings.get<string>('Accounts_SearchFields').trim().split(',');

			users.push(...(await Users.findByActiveUsersExcept(text, usernames, options, searchFields, insiderExtraQuery).toArray()));

			// If the limit was reached, return
			if (this.processLimitAndUsernames(options, usernames, users)) {
				return users;
			}
		}
	}

	async _searchConnectedUsers(userId: string, { text, usernames, options, users }: SearchParams, roomType: RoomType) {
		const searchFields = settings.get<string>('Accounts_SearchFields').trim().split(',');

		users.push(
			...(
				await SubscriptionsRaw.findConnectedUsersExcept(
					userId,
					text,
					usernames,
					searchFields,
					{},
					options.limit || 5,
					roomType,
					undefined,
					{
						readPreference: options.readPreference,
					},
				)
			).map(this.mapOutsiders),
		);

		// If the limit was reached, return
		if (this.processLimitAndUsernames(options, usernames, users)) {
			return users;
		}
	}

	async _searchOutsiderUsers({ text, usernames, options, users, canListOutsiders }: SearchParams) {
		// Then get the outsiders if allowed
		if (canListOutsiders) {
			const searchFields = settings.get<string>('Accounts_SearchFields').trim().split(',');
			users.push(
				...(await Users.findByActiveUsersExcept(text, usernames, options, searchFields, undefined).toArray()).map(this.mapOutsiders),
			);

			// If the limit was reached, return
			if (this.processLimitAndUsernames(options, usernames, users)) {
				return users;
			}
		}
	}

	mapTeams(teams: ITeam[]) {
		return teams.map((t) => ({ ...t, isTeam: true, username: t.name, status: UserStatus.ONLINE }));
	}

	async _searchTeams(userId: string, { text, options, users, mentions }: SearchParams) {
		if (!mentions || settings.get('Troubleshoot_Disable_Teams_Mention')) {
			return users;
		}

		options.limit -= users.length;

		if (options.limit <= 0) {
			return users;
		}

		const teamOptions = { ...options, projection: { name: 1, type: 1 } };
		const teams = await Team.search(userId, text, teamOptions);
		users.push(...this.mapTeams(teams));

		return users;
	}

	async searchUsers({
		userId,
		rid,
		text,
		usernames,
		mentions,
	}: {
		userId: UserId;
		rid?: string;
		text: string;
		usernames: string[];
		mentions?: boolean;
	}) {
		const users: SearchResult[] = [];

		const options = getUserOptions();

		const room = rid ? await Rooms.findOneById(rid, { projection: { ...roomAccessAttributes, _id: 1, t: 1, uids: 1 } }) : null;

		if (rid && !room) {
			return users;
		}

		const canListOutsiders = !!userId && (await hasAllPermissionAsync(userId, ['view-outside-room', 'view-d-room']));
		const canListInsiders = canListOutsiders || (room && (await canAccessRoomAsync(room, userId ? { _id: userId } : undefined)));

		const insiderExtraQuery: Filter<IUser>[] = [];

		if (room) {
			switch (room.t) {
				case 'd':
					insiderExtraQuery.push({
						_id: { $in: (room.uids ?? []).filter((id) => id !== userId) },
					});
					break;
				case 'l':
					insiderExtraQuery.push({
						_id: {
							$in: (await SubscriptionsRaw.findByRoomId(room._id, { projection: { 'u._id': 1 } }).toArray())
								.map((s) => s.u?._id)
								.filter((id) => id && id !== userId),
						},
					});
					break;
				default:
					insiderExtraQuery.push({
						__rooms: room._id,
					});
					break;
			}
		}

		usernames ??= [];

		const searchParams = {
			rid,
			text,
			usernames,
			options,
			users,
			canListOutsiders,
			insiderExtraQuery,
			mentions,
		};

		// Exact match for username only
		if (rid && canListInsiders) {
			const exactMatch = await Users.findOneByUsernameAndRoomIgnoringCase(text, rid, {
				projection: options.projection,
				readPreference: options.readPreference,
			});
			if (exactMatch?.username && usernames.some((name) => name.toLowerCase() === exactMatch.username?.toLowerCase())) {
				usernames.push(exactMatch.username);
			}
			if (exactMatch?.username && !usernames.some((name) => name.toLowerCase() === exactMatch.username?.toLowerCase())) {
				users.push(exactMatch);
				this.processLimitAndUsernames(options, usernames, users);
			}
		}

		if (users.length === 0 && canListOutsiders && text) {
			const exactMatch = await Users.findOneByUsernameIgnoringCase(text, {
				projection: options.projection,
				readPreference: options.readPreference,
			});
			if (exactMatch?.username && usernames.some((name) => name.toLowerCase() === exactMatch.username?.toLowerCase())) {
				usernames.push(exactMatch.username);
			}
			if (exactMatch?.username && !usernames.some((name) => name.toLowerCase() === exactMatch.username?.toLowerCase())) {
				users.push(this.mapOutsiders(exactMatch));
				this.processLimitAndUsernames(options, usernames, users);
			}
		}

		if (canListInsiders && rid) {
			// Search for insiders
			if (await this._searchInsiderUsers(searchParams)) {
				return users;
			}

			// Search for users that the requester has DMs with
			if (userId && (await this._searchConnectedUsers(userId, searchParams, 'd'))) {
				return users;
			}
		}

		// If the user can search outsiders, search for any user in the server
		// Otherwise, search for users that are subscribed to the same rooms as the requester
		if (canListOutsiders) {
			if (await this._searchOutsiderUsers(searchParams)) {
				return users;
			}
		} else if (userId && (await this._searchConnectedUsers(userId, searchParams, 'd'))) {
			return users;
		}

		if (userId && (await this._searchTeams(userId, searchParams))) {
			return users;
		}

		return users;
	}
}
