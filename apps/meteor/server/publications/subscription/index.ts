import type { ISubscription } from '@rocket.chat/core-typings';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Subscriptions } from '@rocket.chat/models';

import { subscriptionFields } from '../../../lib/publishFields';
import { registerMethods } from '../../lib/methods/invokeMethod';

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		'subscriptions/get'(updatedAt?: Date): ISubscription[] | { update: ISubscription[]; remove: { _id: string; _deletedAt: Date }[] };
	}
}

export const getSubscriptions = async (
	uid: string,
	updatedAt?: Date,
): Promise<ISubscription[] | { update: ISubscription[]; remove: { _id: string; _deletedAt: Date }[] }> => {
	const options = { projection: subscriptionFields };

	const records: ISubscription[] = await Subscriptions.findByUserId(uid, options).toArray();

	if (updatedAt instanceof Date) {
		return {
			update: records.filter((record) => {
				return record._updatedAt > updatedAt;
			}),
			remove: await Subscriptions.trashFindDeletedAfter(
				updatedAt,
				{
					'u._id': uid,
				},
				{
					projection: {
						_id: 1,
						_deletedAt: 1,
					},
				},
			).toArray(),
		};
	}

	return records;
};

registerMethods<ServerMethods>({
	async 'subscriptions/get'(updatedAt) {
		const uid = this.userId;
		if (!uid) {
			return [];
		}

		return getSubscriptions(uid, updatedAt);
	},
});
