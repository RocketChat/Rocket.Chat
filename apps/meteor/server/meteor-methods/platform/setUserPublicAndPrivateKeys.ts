import { ClientSafeError } from '@rocket.chat/core-services';
import type { IUserE2EKey } from '@rocket.chat/core-typings';
import { Rooms, Users } from '@rocket.chat/models';

import { RSA_KEY_TYPE } from '../../lib/e2e/functions/listE2EKeys';
import { notifyOnRoomChangedById } from '../../lib/notifyListener';

const isKeysResult = (result: { public_key?: string; private_key?: string }): result is { public_key: string; private_key: string } => {
	return Boolean(result.private_key && result.public_key);
};

export const setUserPublicAndPrivateKeysMethod = async (
	userId: string,
	keyPair: { public_key?: string; private_key?: string; force?: boolean; keys?: IUserE2EKey[] },
): Promise<void> => {
	const { public_key, private_key } = keyPair.keys?.find(({ type }) => type === RSA_KEY_TYPE) ?? keyPair;
	if (!public_key || !private_key) {
		throw new ClientSafeError('error-invalid-params', 'The RSA key pair is required', {
			method: 'e2e.setUserPublicAndPrivateKeys',
		});
	}

	if (!keyPair.force) {
		const keys = await Users.fetchKeysByUserId(userId);

		if (isKeysResult(keys)) {
			throw new ClientSafeError('error-keys-already-set', 'Keys already set', {
				method: 'e2e.setUserPublicAndPrivateKeys',
			});
		}
	}

	const otherKeys = keyPair.keys?.filter(({ type }) => type !== RSA_KEY_TYPE);
	const { matchedCount } = await Users.setE2EPublicAndPrivateKeysByUserId(userId, {
		private_key,
		public_key,
		...(otherKeys?.length && { keys: otherKeys }),
	});
	if (!matchedCount) {
		throw new Error('error-e2e-keys-missing');
	}

	const subscribedRoomIds = await Rooms.getSubscribedRoomIdsWithoutE2EKeys(userId);
	await Rooms.addUserIdToE2EEQueueByRoomIds(subscribedRoomIds, userId);

	void notifyOnRoomChangedById(subscribedRoomIds);
};
