import type { IRoom } from '@rocket.chat/core-typings';
import { hasRoomNativeFederation, isRoomXMPPHostedMuc } from '@rocket.chat/core-typings';

/** Whether invites to `room` name remote members by raw username, since their user record is created only once they are added. */
export const invitesByRawUsername = (room: IRoom): boolean => hasRoomNativeFederation(room) || isRoomXMPPHostedMuc(room);
