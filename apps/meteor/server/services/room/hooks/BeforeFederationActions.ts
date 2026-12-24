import { hasRoomNativeFederation, isRoomFederated, isRoomNativeFederated } from '@rocket.chat/core-typings';
import type { IRoomFederated, IRoomNativeFederated, IRoom } from '@rocket.chat/core-typings';

import { throwIfFederationNotEnabled } from '../../federation/utils';

type FederationRoom = Pick<IRoom, '_id' | 'federated' | 'federation'>;

export class FederationActions {
	public static shouldPerformFederationAction<T extends FederationRoom>(
		room: T,
	): room is T & Required<Pick<IRoomFederated, keyof FederationRoom>> {
		if (!isRoomFederated(room)) {
			return false;
		}

		if (!hasRoomNativeFederation(room)) {
			throw new Error('Room is federated but its not native implementation');
		}

		return true;
	}

	public static shouldSyncRoom<T extends FederationRoom>(room: T): room is T & Pick<IRoomNativeFederated, keyof FederationRoom> {
		return this.shouldPerformFederationAction(room) && isRoomNativeFederated(room);
	}

	public static blockIfRoomFederatedButServiceNotReady(room: IRoom) {
		if (!isRoomFederated(room)) {
			return;
		}

		if (!isRoomNativeFederated(room)) {
			throw new Error('Room is federated but its not native implementation');
		}

		throwIfFederationNotEnabled();
	}
}
