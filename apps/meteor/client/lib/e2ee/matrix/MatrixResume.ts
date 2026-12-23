import { DeviceId, initAsync, OlmMachine, UserId } from '@matrix-org/matrix-sdk-crypto-wasm';

import { matrixResumeStatement } from '../../../../lib/matrixResume';
import { getLiveLoginToken, getStoredItem, STORAGE_KEYS } from '../../sdk/storage';
import { sdk } from '../../SDKClient';
import { requireMatrixAccount } from './MatrixLocalKeys';
import { finishMatrixResume, isMatrixLoginParked, retireMatrixLogin, retirementKey } from './MatrixLogin';
import { matrixOwnerLock } from './MatrixStorage';

async function sign(device: string, userId: string, deviceId: string, statement: string) {
	const store = `rc-matrix:${device}`;
	await requireMatrixAccount(store);
	await initAsync();
	const machine = await OlmMachine.initialize(new UserId(userId), new DeviceId(deviceId), store);
	try {
		const signatures = await machine.sign(statement);
		try {
			return JSON.parse(signatures.asJSON())[userId][`ed25519:${deviceId}`] as string;
		} finally {
			signatures.free();
		}
	} finally {
		machine.close();
	}
}

/** A retired device must never be silently replaced by a login from another tab. */
export async function resolveLoginDevice(token: string, loginId: string): Promise<string> {
	const uid = getStoredItem(STORAGE_KEYS.USER_ID);
	const device = getStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	if (token !== getLiveLoginToken()) throw new Error('Matrix session ended');
	if (!uid || !device) return loginId;
	const [userId, deviceId]: [string, string] = JSON.parse(device);
	const key = `rc-matrix:${device}:login`;
	const current = () => {
		if (
			getLiveLoginToken() !== token ||
			getStoredItem(STORAGE_KEYS.USER_ID) !== uid ||
			getStoredItem(STORAGE_KEYS.MATRIX_DEVICE) !== device ||
			localStorage.getItem(retirementKey(device))
		) {
			throw new Error('Matrix session ended');
		}
	};
	const bound = () => (localStorage.getItem(key) === loginId ? deviceId : loginId);
	if (!isMatrixLoginParked(device)) return bound();
	return navigator.locks.request(`rc-matrix:resume:${deviceId}`, async () => {
		current();
		if (!isMatrixLoginParked(device)) return bound();
		const signature = await navigator.locks.request(matrixOwnerLock(deviceId), async () => {
			current();
			return sign(device, userId, deviceId, matrixResumeStatement(uid, userId, deviceId, loginId));
		});
		current();
		const { result } = await sdk.rest.post('/v1/federation.e2ee.resume', { deviceId, signature });
		current();
		if (result.resumed === false) {
			retireMatrixLogin(device);
			return loginId;
		}
		if (result.resumed !== true) throw new Error('Matrix resume unavailable');
		localStorage.setItem(key, loginId);
		finishMatrixResume(device);
		return deviceId;
	});
}
