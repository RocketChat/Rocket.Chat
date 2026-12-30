import { ClientSafeError } from '@rocket.chat/core-services';
import type { IPermission, RocketChatRecordDeleted } from '@rocket.chat/core-typings';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Permissions } from '@rocket.chat/models';
import type { WithId } from 'mongodb';

import { registerMethods } from '../../../methods/invokeMethod';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		'permissions/get'(
			updatedSince?: Date,
		): Promise<IPermission[] | { update: IPermission[]; remove: WithId<RocketChatRecordDeleted<IPermission>>[] }>;
	}
}

export const permissionsGetMethod = async (
	updatedAt?: Date,
): Promise<IPermission[] | { update: IPermission[]; remove: WithId<RocketChatRecordDeleted<IPermission>>[] }> => {
	const records = await Permissions.find(updatedAt && { _updatedAt: { $gt: updatedAt } }).toArray();

	if (updatedAt instanceof Date) {
		return {
			update: records,
			remove: await Permissions.trashFindDeletedAfter(updatedAt, {}, { projection: { _id: 1, _deletedAt: 1 } }).toArray(),
		};
	}

	return records;
};

registerMethods<ServerMethods>({
	async 'permissions/get'(updatedAt?: Date) {
		if (updatedAt != null && !(updatedAt instanceof Date)) {
			throw new ClientSafeError('error-invalid-arguments', 'Invalid arguments', { method: 'permissions/get' });
		}
		// TODO: should we return this for non logged users?
		// TODO: we could cache this collection

		return permissionsGetMethod(updatedAt);
	},
});
