import { ClientSafeError } from '@rocket.chat/core-services';
import { Rooms, Subscriptions, Users } from '@rocket.chat/models';

import { notifyOnSubscriptionChangedById, notifyOnRoomChangedById } from '../../notifyListener';

const canAnotherDeviceOpenKey = async (rid: string, userId: string, suggestedKey: string): Promise<boolean> => {
	const room = await Rooms.findOneById(rid, { projection: { e2eKeyId: 1 } });
	const { keys = [] } = await Users.fetchKeysByUserId(userId);
	return keys.some(({ type }) => suggestedKey.startsWith(`${room?.e2eKeyId}.${type}.`));
};

export async function handleSuggestedGroupKey(
	handle: 'accept' | 'reject',
	rid: string,
	userId: string | null,
	method: string,
): Promise<void> {
	if (!userId) {
		throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', { method });
	}

	const sub = await Subscriptions.findOneByRoomIdAndUserId(rid, userId);
	if (!sub) {
		throw new ClientSafeError('error-subscription-not-found', 'Subscription not found', { method });
	}

	const { E2ESuggestedKey: suggestedKey } = sub;
	if (!suggestedKey?.trim()) {
		throw new ClientSafeError('error-no-suggested-key-available', 'No suggested key available', { method });
	}

	// A member with the room key keeps it: the suggestion is only discarded.
	const needsKey = !sub.E2EKey;

	if (handle === 'accept') {
		if (needsKey) {
			// A merging process can happen here, but we're not doing that for now
			// If a user already has oldRoomKeys, we will ignore the suggested ones
			const oldKeys = sub.oldRoomKeys ? undefined : sub.suggestedOldRoomKeys;
			const accepted = await Subscriptions.acceptGroupE2ESuggestedKey(sub._id, suggestedKey, oldKeys);
			if (!accepted.modifiedCount) {
				throw new ClientSafeError('error-no-suggested-key-available', 'No suggested key available', { method });
			}
		}

		const { modifiedCount } = await Rooms.removeUsersFromE2EEQueueByRoomId(sub.rid, [userId]);
		if (modifiedCount) {
			void notifyOnRoomChangedById(sub.rid);
		}
	}

	if (needsKey && handle === 'reject') {
		if (await canAnotherDeviceOpenKey(rid, userId, suggestedKey)) {
			return;
		}

		const { modifiedCount } = await Rooms.addUserIdToE2EEQueueByRoomIds([sub.rid], userId);
		if (modifiedCount) {
			void notifyOnRoomChangedById(sub.rid);
		}
	}

	const { modifiedCount } = await Subscriptions.unsetGroupE2ESuggestedKeyAndOldRoomKeys(sub._id, suggestedKey);
	if (modifiedCount) {
		void notifyOnSubscriptionChangedById(sub._id);
	}
}
