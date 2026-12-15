import type { IRoom } from '@rocket.chat/core-typings';
import { isRoomXMPPFederated } from '@rocket.chat/core-typings';

/** Which message actions reach the other servers of a room federated over XMPP (xmpp-server fmn-spiral-6 message-actions R4) */
const XMPP_CARRIES = { reaction: false, quote: false, thread: false };

export type MessageActionOverXmpp = keyof typeof XMPP_CARRIES;

/** Whether a reaction, quote or thread reply made in the room reaches every member, so the message toolbar may offer it */
export const roomTakesMessageAction = (room: Partial<IRoom>, action: MessageActionOverXmpp): boolean =>
	XMPP_CARRIES[action] || !isRoomXMPPFederated(room);
