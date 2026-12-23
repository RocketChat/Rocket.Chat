import { isRoomFederated, isRoomNativeFederated, isUserXMPPFederated } from '@rocket.chat/core-typings';
import type { AtLeast, IMessage, IRoom, IUser } from '@rocket.chat/core-typings';

import { isFederationEnabled, throwIfXMPPRoomIsReadOnly } from '../../federation/utils';

export class FederationActions {
	public static shouldPerformAction(_message: IMessage, room: AtLeast<IRoom, 'federated'>): boolean {
		if (!isRoomFederated(room)) {
			return true;
		}

		if (!isRoomNativeFederated(room)) {
			return false;
		}

		return isFederationEnabled();
	}

	/** Refuses what a local user does in an XMPP room while XMPP is off (configuration-and-lifecycle R16). */
	public static throwIfXMPPRoomIsReadOnly(room: Partial<IRoom>, author?: Partial<IUser>): void {
		// A peer does not send a refused message again, and the service still delivers for a moment after XMPP goes off
		if (author && isUserXMPPFederated(author)) {
			return;
		}
		throwIfXMPPRoomIsReadOnly(room);
	}
}
