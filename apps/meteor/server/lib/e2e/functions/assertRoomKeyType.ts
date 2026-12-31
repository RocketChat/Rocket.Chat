import { ClientSafeError } from '@rocket.chat/core-services';
import type { IRoom } from '@rocket.chat/core-typings';
import { Rooms, Subscriptions, Users } from '@rocket.chat/models';
import { e2eKeyTypes } from '@rocket.chat/rest-typings';

import { settings } from '../../../settings';
import { RSA_KEY_TYPE } from './listE2EKeys';

const getRoomKeyType = (roomKeyId: string) => (roomKeyId.includes('.') ? roomKeyId.split('.')[0] : RSA_KEY_TYPE);

const getMemberIds = async (rid: IRoom['_id']) => {
	const room = await Rooms.findOneById<Pick<IRoom, '_id' | 'uids'>>(rid, { projection: { uids: 1 } });
	if (room?.uids) {
		return room.uids;
	}
	const subscriptions = await Subscriptions.findByRoomIdExceptBanned(rid, { projection: { 'u._id': 1 } }).toArray();
	return subscriptions.map(({ u }) => u._id);
};

const isMissingToAMember = async (rid: IRoom['_id'], type: string) =>
	(await Users.countActiveByIdsWithoutE2EKeyType(await getMemberIds(rid), type)) > 0;

export const assertRoomKeyType = async (rid: IRoom['_id'], newRoomKeyId: string, currentRoomKeyId?: string): Promise<void> => {
	const type = getRoomKeyType(newRoomKeyId);
	const currentType = currentRoomKeyId ? getRoomKeyType(currentRoomKeyId) : RSA_KEY_TYPE;
	if (type === currentType) {
		return;
	}

	const isOlder = e2eKeyTypes.indexOf(type) < e2eKeyTypes.indexOf(currentType);
	if ((isOlder && settings.get<boolean>('E2E_Enable_Post_Quantum')) || (type !== RSA_KEY_TYPE && (await isMissingToAMember(rid, type)))) {
		throw new ClientSafeError('error-room-key-type-not-allowed', 'The room cannot use this type of key');
	}
};
