import type { IRole, IRoom } from '@rocket.chat/core-typings';
import { Roles, Subscriptions, Users } from '@rocket.chat/models';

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
