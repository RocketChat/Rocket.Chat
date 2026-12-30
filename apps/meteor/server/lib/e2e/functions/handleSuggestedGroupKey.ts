import { ClientSafeError } from '@rocket.chat/core-services';
import { Rooms, Subscriptions } from '@rocket.chat/models';

import { notifyOnSubscriptionChangedById, notifyOnRoomChangedById } from '../../notifyListener';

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
			const oldKeys =
				sub.suggestedOldRoomKeys &&
				[
					...(sub.oldRoomKeys ?? []),
					...sub.suggestedOldRoomKeys.filter(({ e2eKeyId }) => !sub.oldRoomKeys?.some((key) => key.e2eKeyId === e2eKeyId)),
				].slice(0, 10);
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
