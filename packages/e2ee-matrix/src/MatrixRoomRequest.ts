import type { IRoom } from '@rocket.chat/core-typings';
import type { MatrixDeviceRequest, MatrixDeviceResult } from '@rocket.chat/rest-typings';

import { getMatrixHost } from './host.js';
import { resolveLoginDevice } from './MatrixResume.js';
import { getMatrixStorage } from './storage.js';

export async function getDeviceId(): Promise<string> {
	const token = getMatrixStorage().getLiveLoginToken();
	if (!token) throw new Error('Matrix device requires an active login');
	const encoder = new TextEncoder();
	const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
	const tokenHash = btoa(String.fromCharCode(...(await hash(token))));
	const digest = await hash(`matrix-device:${tokenHash}`);
	const loginId = `RC${Array.from(digest.subarray(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
	return resolveLoginDevice(token, loginId);
}

export const postMatrixRequest = async <T extends MatrixDeviceRequest>(params: T): Promise<MatrixDeviceResult<T>> => {
	const { result } = await getMatrixHost().rest.post('/v1/federation.e2ee', params);
	return result as MatrixDeviceResult<T>;
};

const encryptedRoomKey = (rid: string) => `rc-matrix:encrypted-room:${rid}`;

export const rememberMatrixEncryption = (rid: string): void => localStorage.setItem(encryptedRoomKey(rid), '1');

/** Matrix encryption cannot be turned off, so a room this browser saw encrypted is never clear again. */
export const wasMatrixEncrypted = (rid: string): boolean => localStorage.getItem(encryptedRoomKey(rid)) !== null;

/** Asks the server whether the room has no encryption, so an ordinary room still works without the engine. */
export const isClearMatrixRoom = async (room: IRoom): Promise<boolean> => {
	if (room.encrypted || room.federation?.encryption || wasMatrixEncrypted(room._id)) return false;
	const token = getMatrixStorage().getLiveLoginToken();
	const result = await postMatrixRequest({ rid: room._id, deviceId: await getDeviceId(), op: 'info', body: {} });
	return (
		token === getMatrixStorage().getLiveLoginToken() &&
		result.encryption === null &&
		!!result.roomId &&
		result.roomId === room.federation?.mrid &&
		Array.isArray(result.peers) &&
		result.peers.includes(result.userId)
	);
};
