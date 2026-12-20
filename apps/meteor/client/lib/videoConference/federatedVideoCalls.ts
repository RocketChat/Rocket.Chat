import type { IRoom } from '@rocket.chat/core-typings';
import { isRoomFederated, isRoomNativeFederated } from '@rocket.chat/core-typings';

/**
 * Whether a room can hold a video call as far as federation goes: any room outside it, and a native federated room
 * where federated calls are enabled.
 */
export const federationAllowsVideoCall = (room: Partial<IRoom>, federatedCallsEnabled: boolean): boolean =>
	!isRoomFederated(room) || (federatedCallsEnabled && isRoomNativeFederated(room));

/**
 * Whether a person with no DM yet could be called, as far as federation goes. Only a Matrix user's DM is a Matrix
 * room, and a Matrix user's username is their Matrix id; a user of another federation cannot be called.
 */
export const federationAllowsVideoCallWith = (user: { username?: string; federated?: boolean }, federatedCallsEnabled: boolean): boolean =>
	!user.federated || (federatedCallsEnabled && /^@[^:]+:.+$/.test(user.username ?? ''));
