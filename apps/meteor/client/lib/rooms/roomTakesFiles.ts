import type { IRoom } from '@rocket.chat/core-typings';
import { isRoomXMPPFederated } from '@rocket.chat/core-typings';

/** Whether files can reach the other servers of a room federated over XMPP (xmpp-server fmn-spiral-6 file-transfer R5) */
const XMPP_FILE_TRANSFER_AVAILABLE = false;

/** Whether a file sent to the room reaches every member, so the composer may offer to send one */
export const roomTakesFiles = (room: Partial<IRoom>): boolean => XMPP_FILE_TRANSFER_AVAILABLE || !isRoomXMPPFederated(room);
