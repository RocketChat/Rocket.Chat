import type { PresenceScope } from '@rocket.chat/core-services';
import { type UserStatus } from '@rocket.chat/core-typings';
import type { UserWithRoleAndSubscriptionData } from '@rocket.chat/model-typings';
import { Subscriptions, Users } from '@rocket.chat/models';
import { escapeRegExp } from '@rocket.chat/tools';
import type { Document } from 'mongodb';

import { settings } from '../settings';
import { effectiveStatusExpression, effectiveStatusFilter } from './statusVisibility/effectiveStatus';

type FindUsersParam = {
	rid: string;
	status?: UserStatus[];
	hidden: PresenceScope;
	skip?: number;
	limit?: number;
	filter?: string;
	sort?: Record<string, any>;
	exceptions?: string[];
	extraQuery?: Document[];
};

export async function findUsersOfRoomOrderedByRole({
	rid,
	status,
	hidden,
	skip = 0,
	limit = 0,
	filter = '',
	sort = {},
	exceptions = [],
	extraQuery = [],
}: FindUsersParam): Promise<{ members: UserWithRoleAndSubscriptionData[]; total: number }> {
	const searchFields = settings.get<string>('Accounts_SearchFields').trim().split(',');
	const termRegex = new RegExp(escapeRegExp(filter), 'i');
	const orStmt = filter && searchFields.length ? searchFields.map((field) => ({ [field.trim()]: termRegex })) : [];

	const { rolePriority: rolePrioritySort, username: usernameSort } = sort;

	const sortCriteria = {
		rolePriority: rolePrioritySort ?? 1,
		statusSortKey: -1,
		...(usernameSort
			? { username: usernameSort }
			: {
					...(settings.get('UI_Use_Real_Name') ? { name: 1 } : { username: 1 }),
				}),
	};

	const matchUserFilter = {
		$and: [
			{
				__rooms: rid,
				active: true,
				username: {
					$exists: true,
					...(exceptions.length > 0 && { $nin: exceptions }),
				},
				...(filter && orStmt.length > 0 && { $or: orStmt }),
			},
			...(status ? [effectiveStatusFilter(status, hidden)] : []),
			...extraQuery,
		],
	};

	const visibleStatus = effectiveStatusExpression(hidden);

	const membersResult = Users.findRoomMembersSortedByRole({
		rid,
		matchUserFilter,
		visibleStatus,
		sortCriteria,
		skip,
		limit,
		subscriptionsCollection: Subscriptions.getCollectionName(),
	});

	const [members, totalCount] = await Promise.all([membersResult.toArray(), Users.countDocuments(matchUserFilter)]);

	return {
		members: members.map((member: UserWithRoleAndSubscriptionData & { rolePriority?: number }) => {
			delete member.rolePriority;
			return member;
		}),
		total: totalCount,
	};
}
