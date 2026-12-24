import type { IRole, IUser, AtLeast, ISubscription, Serialized } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';
import { useEndpoint, useSetting, useStream } from '@rocket.chat/ui-contexts';
import type { InfiniteData, QueryClient } from '@tanstack/react-query';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { calculateRoomRolePriorityFromRoles } from '../../../lib/roles/calculateRoomRolePriorityFromRoles';
import { roomsQueryKeys } from '../../lib/queryKeys';

type MembersListOptions = {
	rid: string;
	type: 'all' | 'online';
	limit: number;
	debouncedText: string;
	roomType: 'd' | 'p' | 'c';
};

const endpointsByRoomType = {
	d: '/v1/im.members',
	p: '/v1/rooms.membersOrderedByRole',
	c: '/v1/rooms.membersOrderedByRole',
} as const;

export type RoomMember = Serialized<
	Pick<IUser, 'username' | '_id' | 'name' | 'status' | 'federated' | 'sipExtension'> & { roles?: IRole['_id'][] } & {
		// im.members can return an empty subscription object when none is found
		subscription: Partial<Pick<ISubscription, '_id' | 'status' | 'ts' | 'roles'>>;
	}
>;

type MembersListPage = {
	members: RoomMember[];
	count: number;
	total: number;
	offset: number;
};

const getSortedMembers = (members: RoomMember[], useRealName = false) => {
	const membersWithRolePriority: (RoomMember & { rolePriority: number })[] = members.map((member) => ({
		...member,
		rolePriority: calculateRoomRolePriorityFromRoles(member.roles ?? []),
	}));

	return membersWithRolePriority.sort((a, b) => {
		if (a.rolePriority !== b.rolePriority) {
			return a.rolePriority - b.rolePriority;
		}

		if (a.status !== b.status) {
			if (!a.status || a.status === UserStatus.OFFLINE) {
				return 1;
			}
			if (!b.status || b.status === UserStatus.OFFLINE) {
				return -1;
			}
			return a.status.localeCompare(b.status) * -1;
		}

		if (useRealName && a.name && b.name) {
			return a.name.localeCompare(b.name);
		}

		const aUsername = a.username ?? '';
		const bUsername = b.username ?? '';
		return aUsername.localeCompare(bUsername);
	});
};

const updateMemberInCache = (
	options: Pick<MembersListOptions, 'rid' | 'roomType' | 'type' | 'debouncedText'>,
	queryClient: QueryClient,
	memberId: string,
	role: AtLeast<IRole, '_id'>,
	type: 'removed' | 'changed' | 'added',
	useRealName = false,
) => {
	queryClient.setQueryData(
		roomsQueryKeys.members(options.rid, options.roomType, options.type, options.debouncedText),
		(oldData: InfiniteData<MembersListPage>) => {
			if (!oldData) {
				return oldData;
			}

			const allMembers = oldData.pages.flatMap((page) =>
				page.members.map((member) => {
					if (member._id !== memberId) {
						return member;
					}

					const roles = member.roles ?? [];
					if (type === 'added' && !roles.includes(role._id)) {
						return { ...member, roles: [...roles, role._id] };
					}
					if (type === 'removed') {
						return { ...member, roles: roles.filter((roleId) => roleId !== role._id) };
					}

					return member;
				}),
			);

			const sortedMembers = getSortedMembers(allMembers, useRealName);

			const newPages = oldData.pages.map((page) => {
				const { count, offset } = page;
				const newPage = {
					...page,
					members: sortedMembers.slice(offset, offset + count),
				};

				return newPage;
			});

			return {
				...oldData,
				pages: newPages,
			};
		},
	);
};

export const useMembersList = (options: MembersListOptions) => {
	const { rid, roomType, type, debouncedText } = options;
	const getMembers = useEndpoint('GET', endpointsByRoomType[roomType]);
	const useRealName = useSetting<boolean>('UI_Use_Real_Name', false);
	const queryClient = useQueryClient();

	const subscribeToNotifyLoggedIn = useStream('notify-logged');
	useEffect(() => {
		const unsubscribe = subscribeToNotifyLoggedIn('roles-change', ({ type: changeType, ...role }) => {
			if (!role.scope || role.scope !== rid || !role.u?._id) {
				return;
			}

			updateMemberInCache({ rid, roomType, type, debouncedText }, queryClient, role.u._id, role as IRole, changeType, useRealName);
		});
		return unsubscribe;
	}, [debouncedText, queryClient, rid, roomType, subscribeToNotifyLoggedIn, type, useRealName]);

	return useInfiniteQuery({
		queryKey: roomsQueryKeys.members(options.rid, options.roomType, options.type, options.debouncedText),
		queryFn: async ({ pageParam }): Promise<MembersListPage> => {
			const start = pageParam ?? 0;

			const { members, count, offset, total } = await getMembers({
				roomId: options.rid,
				offset: start,
				count: options.limit,
				...(options.debouncedText && { filter: options.debouncedText }),
				...(options.type !== 'all' && { status: [options.type] }),
			});

			return { members, count, offset, total };
		},
		getNextPageParam: (lastPage) => {
			const offset = lastPage.offset + lastPage.count;
			// if the offset is greater than the total, return undefined to stop the query from trying to fetch another page
			return offset >= lastPage.total ? undefined : offset;
		},
		initialPageParam: 0,
	});
};
