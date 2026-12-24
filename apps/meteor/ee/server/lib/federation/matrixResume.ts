import { createPublicKey, verify } from 'node:crypto';

import type { IMatrixLoginBinding } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-matrix';
import { Users } from '@rocket.chat/models';

import { matrixResumeStatement } from '../../../../lib/matrixResume';
import { matrixDeviceId } from '../../../../server/lib/messages/matrixDeviceId';
import { currentMatrixLogin } from '../../../../server/lib/messages/matrixLogin';

type Login = NonNullable<Awaited<ReturnType<typeof currentMatrixLogin>>>;

/** Only enroll a key accepted by the local homeserver, including pre-upgrade active devices. */
export async function enrollMatrixDevice(uid: string, token: string, userId: string, current: Login) {
	if (current.login.matrixDevice) return;
	const { deviceId } = current;
	const { device_keys: keys } = await federationSDK.e2ee.query({ device_keys: { [userId]: [deviceId] } });
	const deviceKeys = keys[userId]?.[deviceId]?.keys;
	if (!deviceKeys || typeof deviceKeys !== 'object') return;
	const publicKey = (deviceKeys as Record<string, unknown>)[`ed25519:${deviceId}`];
	if (typeof publicKey !== 'string' || !/^[a-zA-Z0-9+/]{43}$/.test(publicKey)) return;
	await Users.enrollMatrixLogin(uid, token, { deviceId, userId, publicKey }, new Date(current.cutoff));
}

function suspended(current: Login, deviceId: string): IMatrixLoginBinding | undefined {
	const parked = current.matrixSuspended.find((item) => item.deviceId === deviceId);
	if (parked) return parked;
	// The regular expiration sweep may not have run yet.
	for (const item of current.loginTokens) {
		if ('when' in item && +item.when < current.cutoff && item.matrixDevice?.deviceId === deviceId) return item.matrixDevice;
	}
}

export async function resumeMatrixDevice(uid: string, token: string, userId: string, deviceId: string, signature: string) {
	const current = await currentMatrixLogin(uid, token, true);
	if (!current || `@${current.username}:${federationSDK.getConfig('serverName')}` !== userId) return false;
	const binding = current.login.matrixDevice ?? suspended(current, deviceId);
	if (binding?.userId !== userId || binding.deviceId !== deviceId) return false;
	const key = createPublicKey({
		format: 'jwk',
		key: {
			kty: 'OKP',
			crv: 'Ed25519',
			x: Buffer.from(binding.publicKey, 'base64').toString('base64url'),
		},
	});
	const statement = matrixResumeStatement(uid, userId, deviceId, matrixDeviceId(token));
	if (!verify(null, Buffer.from(statement), key, Buffer.from(signature, 'base64'))) return false;
	if ((await federationSDK.e2ee.status(userId, deviceId)) !== 'active') return false;
	if (current.login.matrixDevice) return true;
	const result = await Users.resumeMatrixLogin(uid, token, binding, new Date(current.cutoff));
	if (!result.modifiedCount) return false;
	return (await federationSDK.e2ee.status(userId, deviceId)) === 'active';
}
