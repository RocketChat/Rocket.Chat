import { Authorization } from '@rocket.chat/core-services';
import type { IRole, IRoom, IUser } from '@rocket.chat/core-typings';
import type { FindPaginated } from '@rocket.chat/model-typings';
import { Subscriptions, Users } from '@rocket.chat/models';
import { compact } from 'lodash';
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

		return Users.findByIds<IUser | P>(compact(userIds), options);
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

			return Users.findPaginated({ _id: { $in: compact(subscriptions) } }, options || {});
		}
		case 'Users':
		default:
			return Users.findPaginatedUsersInRoles([roleId], options);
	}
}

export async function countUsersInRole(roleId: IRole['_id'], scope?: IRoom['_id']): Promise<number> {
	const roleScope = await Authorization.getRoleScope(roleId);
	if (!roleScope) {
		throw new Error('role not found');
	}

	if (roleScope === 'Subscriptions') {
		return Subscriptions.countUsersInRoles([roleId], scope);
	}

	return Users.countUsersInRoles([roleId]);
}
