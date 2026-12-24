import { isRoomNativeFederated } from '@rocket.chat/core-typings';
import { License } from '@rocket.chat/license';
import { Rooms, Subscriptions } from '@rocket.chat/models';

import { settings } from '../../../server/settings';

export function matrixDirectoryOutage(error: unknown) {
	if (error instanceof Error && 'code' in error && error.code === 'M_MATRIX_DIRECTORY_UNAVAILABLE') {
		return { errorType: 'error-matrix-directory-unavailable', error: 'Matrix device directory temporarily unavailable' } as const;
	}
}

export function matrixDeliveryEnabled() {
	const enabled = settings.get<boolean>('Federation_Service_Enabled');
	const encrypted = settings.get<boolean>('Federation_Service_Join_Encrypted_Rooms');
	if (enabled === undefined || encrypted === undefined) throw new Error('Matrix settings unavailable');
	return enabled && encrypted && License.hasModule('federation');
}

export async function getSubscribedMatrixRoom(rid: string, userId: string) {
	const [room, subscription] = await Promise.all([
		Rooms.findOneById(rid, { readPreference: 'primary' }),
		Subscriptions.findOneByRoomIdAndUserId(rid, userId, { projection: { status: 1 }, readPreference: 'primary' }),
	]);
	if (!room || !isRoomNativeFederated(room) || (room.t !== 'd' && room.t !== 'p') || !subscription || subscription.status) {
		return;
	}
	return room;
}
