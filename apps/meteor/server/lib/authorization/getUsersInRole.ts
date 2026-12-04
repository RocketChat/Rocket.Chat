import type { IRole, IRoom, IUser } from '@rocket.chat/core-typings';
import type { FindPaginated } from '@rocket.chat/model-typings';
import { Roles, Subscriptions, Users } from '@rocket.chat/models';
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
	const role = await Roles.findOneById<Pick<IRole, '_id' | 'scope'>>(roleId, { projection: { scope: 1 } });
	if (!role) {
		throw new Error('role not found');
	}

	if (role.scope === 'Subscriptions') {
		const userIds = await Subscriptions.findByRolesAndRoomId({ roles: role._id, rid: scope }, { projection: { 'u._id': 1 } })
			.map((subscription) => subscription.u?._id)
			.toArray();

		return Users.findByIds<IUser | P>(compact(userIds), options);
	}

	return Users.findUsersInRoles<IUser | P>([role._id], null, options);
}

export async function getUsersInRolePaginated(
	roleId: IRole['_id'],
	scope: string | undefined,
	options?: any,
): Promise<FindPaginated<FindCursor<IUser>>> {
	if (process.env.NODE_ENV === 'development' && (scope === 'Users' || scope === 'Subscriptions')) {
		throw new Error('Roles.findUsersInRole method received a role scope instead of a scope value.');
	}

	const role = await Roles.findOneById<Pick<IRole, '_id' | 'scope'>>(roleId, { projection: { scope: 1 } });
	if (!role) {
		throw new Error('role not found');
	}

	switch (role.scope) {
		case 'Subscriptions': {
			const subscriptions = await Subscriptions.findByRolesAndRoomId({ roles: role._id, rid: scope }, { projection: { 'u._id': 1 } })
				.map((subscription) => subscription.u?._id)
				.toArray();

			return Users.findPaginated({ _id: { $in: compact(subscriptions) } }, options || {});
		}
		case 'Users':
		default:
			return Users.findPaginatedUsersInRoles([role._id], options);
	}
}

export async function countUsersInRole(roleId: IRole['_id'], scope?: IRoom['_id']): Promise<number> {
	const role = await Roles.findOneById<Pick<IRole, '_id' | 'scope'>>(roleId, { projection: { scope: 1 } });
	if (!role) {
		throw new Error('role not found');
	}

	if (role.scope === 'Subscriptions') {
		return Subscriptions.countUsersInRoles([role._id], scope);
	}

	return Users.countUsersInRoles([role._id]);
}
