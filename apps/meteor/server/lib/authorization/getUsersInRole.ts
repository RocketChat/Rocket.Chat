import { Authorization } from '@rocket.chat/core-services';
import type { IRole, IUser } from '@rocket.chat/core-typings';
import type { FindPaginated } from '@rocket.chat/model-typings';
import { Subscriptions, Users } from '@rocket.chat/models';
import { isTruthy } from '@rocket.chat/tools';
import type { Document, FindCursor, FindOptions } from 'mongodb';

export function getUsersInRole(roleId: IRole['_id'], scope?: string): Promise<FindCursor<IUser>>;

export function getUsersInRole(roleId: IRole['_id'], scope: string | undefined, options: FindOptions<IUser>): Promise<FindCursor<IUser>>;

export function getUsersInRole<P extends Document = IUser>(
	roleId: IRole['_id'],
	scope: string | undefined,
	options: FindOptions<P extends IUser ? IUser : P>,
): Promise<FindCursor<P extends IUser ? IUser : P>>;

export async function getUsersInRole<P extends Document = IUser>(
	roleId: IRole['_id'],
	scope: string | undefined,
	options?: any,
): Promise<FindCursor<IUser | P>> {
	const roleScope = await Authorization.getRoleScope(roleId);
	if (!roleScope) {
		throw new Error('role not found');
	}

	if (roleScope === 'Subscriptions') {
		const userIds = await Subscriptions.findByRolesAndRoomId({ roles: roleId, rid: scope }, { projection: { 'u._id': 1 } })
			.map((subscription) => subscription.u?._id)
			.toArray();

		return Users.findByIds<IUser | P>(userIds.filter(isTruthy), options);
	}

	return Users.findUsersInRoles<IUser | P>([roleId], null, options);
}

export async function getUsersInRolePaginated(
	roleId: IRole['_id'],
	scope: string | undefined,
	options?: any,
): Promise<FindPaginated<FindCursor<IUser>>> {
	if (process.env.NODE_ENV === 'development' && (scope === 'Users' || scope === 'Subscriptions')) {
		throw new Error('Roles.findUsersInRole method received a role scope instead of a scope value.');
	}

	const roleScope = await Authorization.getRoleScope(roleId);
	if (!roleScope) {
		throw new Error('role not found');
	}

	switch (roleScope) {
		case 'Subscriptions': {
			const subscriptions = await Subscriptions.findByRolesAndRoomId({ roles: roleId, rid: scope }, { projection: { 'u._id': 1 } })
				.map((subscription) => subscription.u?._id)
				.toArray();

			return Users.findPaginated({ _id: { $in: subscriptions.filter(isTruthy) } }, options || {});
		}
		case 'Users':
		default:
			return Users.findPaginatedUsersInRoles([roleId], options);
	}
}
