import { ClientSafeError } from '@rocket.chat/core-services';
import { Rooms, Users } from '@rocket.chat/models';

import { notifyOnRoomChangedById } from '../../lib/notifyListener';

export const setUserPublicAndPrivateKeysMethod = async (
	userId: string,
	keyPair: { public_key: string; private_key: string; force?: boolean },
): Promise<void> => {
	const { matchedCount } = await Users.setE2EPublicAndPrivateKeysByUserId(userId, {
		private_key: keyPair.private_key,
		public_key: keyPair.public_key,
		force: keyPair.force,
	});

	if (!matchedCount) {
		throw new ClientSafeError('error-keys-already-set', 'Keys already set', {
			method: 'e2e.setUserPublicAndPrivateKeys',
		});
	}

	const subscribedRoomIds = await Rooms.getSubscribedRoomIdsWithoutE2EKeys(userId);
	await Rooms.addUserIdToE2EEQueueByRoomIds(subscribedRoomIds, userId);

	void notifyOnRoomChangedById(subscribedRoomIds);
};
