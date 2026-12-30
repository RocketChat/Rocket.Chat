import { matrixResumeStatement } from '@rocket.chat/core-typings';

import { getMatrixHost } from './host.js';
import { requireMatrixAccount } from './MatrixLocalKeys.js';
import { finishMatrixResume, isMatrixLoginParked, retireMatrixLogin, retirementKey } from './MatrixLogin.js';
import { matrixOwnerLock } from './MatrixStorage.js';
import { getMatrixStorage } from './storage.js';

async function sign(device: string, userId: string, deviceId: string, statement: string) {
	const store = `rc-matrix:${device}`;
	await requireMatrixAccount(store);
	// Every login reaches this module, and only a parked one needs the bindings.
	const { DeviceId, initAsync, OlmMachine, UserId } = await import('@matrix-org/matrix-sdk-crypto-wasm');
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
	const uid = getMatrixStorage().get('USER_ID');
	const device = getMatrixStorage().get('MATRIX_DEVICE');
	if (token !== getMatrixStorage().getLiveLoginToken()) throw new Error('Matrix session ended');
	if (!uid || !device) return loginId;
	const [userId, deviceId]: [string, string] = JSON.parse(device);
	const key = `rc-matrix:${device}:login`;
	const current = () => {
		if (
			getMatrixStorage().getLiveLoginToken() !== token ||
			getMatrixStorage().get('USER_ID') !== uid ||
			getMatrixStorage().get('MATRIX_DEVICE') !== device ||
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
		const { result } = await getMatrixHost().rest.post('/v1/federation.e2ee.resume', { deviceId, signature });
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
