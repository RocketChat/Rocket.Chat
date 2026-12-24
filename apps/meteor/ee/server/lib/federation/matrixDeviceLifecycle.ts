import type { IMeteorLoginToken, IPersonalAccessToken, IUser } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-matrix';
import { Logger } from '@rocket.chat/logger';
import { Users } from '@rocket.chat/models';

import { matrixDeviceId } from '../../../../server/lib/messages/matrixDeviceId';
import { matrixLoginCutoff, matrixLoginFields } from '../../../../server/lib/messages/matrixLogin';
import { lastRetirementSweep, retirementFailures } from './matrixMetrics';

const logger = new Logger('MatrixDeviceLifecycle');
const loginFields = {
	...matrixLoginFields,
	projection: { ...matrixLoginFields.projection, 'services.resume.matrixSuspended': 1 },
} as const;

function loginDevice(token: IMeteorLoginToken | IPersonalAccessToken, cutoff: number, userId: string) {
	if ('type' in token && token.type === 'personalAccessToken') return;
	if (!('when' in token) || !(+token.when >= cutoff) || !token.hashedToken) return;
	if (token.matrixDevice) return token.matrixDevice.userId === userId ? token.matrixDevice.deviceId : undefined;
	return matrixDeviceId(token.hashedToken);
}

function retainedDevices(user: IUser, cutoff: number, userId: string) {
	const ids = new Set<string>();
	for (const item of user.services?.resume?.matrixSuspended ?? []) {
		if (item.userId === userId) ids.add(item.deviceId);
	}
	for (const token of user.services?.resume?.loginTokens ?? []) {
		const id = loginDevice(token, cutoff, userId);
		if (id) ids.add(id);
		else if ('when' in token && +token.when < cutoff && token.matrixDevice?.userId === userId) ids.add(token.matrixDevice.deviceId);
	}
	return ids;
}

/** Check one current login without publishing device changes from inside a delivery queue. */
export async function getLiveMatrixUser(uid: string, userId: string, deviceId: string) {
	const serverName = federationSDK.getConfig('serverName');
	if (!serverName) throw new Error('Matrix server unavailable');
	const [cutoff, user] = await Promise.all([
		matrixLoginCutoff(),
		Users.findOneById(uid, {
			projection: { ...matrixLoginFields.projection, roles: 1, emails: 1, type: 1 },
			readPreference: 'primary',
		}),
	]);
	if (!user?.active || !user.username || `@${user.username}:${serverName}` !== userId) return;

	const { services, ...account } = user;
	if (services?.resume?.loginTokens?.some((token) => loginDevice(token, cutoff, userId) === deviceId)) return account;
}

async function retireDevice(userId: string, deviceId: string) {
	try {
		await federationSDK.e2ee.retire(userId, deviceId);
	} catch (error) {
		retirementFailures.inc();
		throw error;
	}
}

/** Reject a device registration that lost its login before or during key publication. */
export async function isLiveMatrixDevice(uid: string, userId: string, deviceId: string) {
	if (await getLiveMatrixUser(uid, userId, deviceId)) return true;
	const account = await Users.findOneById(uid, loginFields);
	if (
		!account?.active ||
		`@${account.username}:${federationSDK.getConfig('serverName')}` !== userId ||
		!retainedDevices(account, await matrixLoginCutoff(), userId).has(deviceId)
	)
		await retireDevice(userId, deviceId);
	return false;
}

type DeviceBatch = Map<string, { deviceIds: string[]; dehydratedDeviceId?: string }>;

async function reconcileBatch(batch: DeviceBatch, serverName: string, cutoff: number) {
	let complete = true;
	// Read the directory first: a login created during the scan must never be compared with an older user snapshot.
	const users = await Users.findByUsernames([...batch.keys()], loginFields).toArray();
	const accounts = new Map(users.map((user) => [user.username, user]));
	for (const [username, { deviceIds, dehydratedDeviceId }] of batch) {
		const account = accounts.get(username);
		const live = account?.active ? retainedDevices(account, cutoff, `@${username}:${serverName}`) : undefined;
		// The recovery recipient belongs to the account, not to the login that published it.
		const devices = !live && dehydratedDeviceId ? [...deviceIds, dehydratedDeviceId] : deviceIds;
		for (const device of devices) {
			if (device !== dehydratedDeviceId && (!/^RC[0-9a-f]{32}$/.test(device) || live?.has(device))) continue;
			try {
				await retireDevice(`@${username}:${serverName}`, device);
			} catch {
				complete = false;
				logger.warn('Matrix device retirement failed; the next reconciliation will retry');
			}
		}
	}
	return complete;
}

/** An unscoped pass covers missed notifications, account deletion and previous usernames. */
export async function reconcileMatrixDevices(uid?: string) {
	const serverName = federationSDK.getConfig('serverName');
	if (!serverName) return;
	const user = uid ? await Users.findOneById(uid, { projection: { username: 1 }, readPreference: 'primary' }) : undefined;
	const only = user?.username ? `@${user.username}:${serverName}` : undefined;
	const batch: DeviceBatch = new Map();
	let complete = true;
	let cutoff: number | undefined;
	for await (const account of federationSDK.e2ee.localDevices(only)) {
		const { userId } = account;
		const separator = userId.indexOf(':');
		if (!userId.startsWith('@') || separator < 2 || userId.slice(separator + 1) !== serverName) continue;
		batch.set(userId.slice(1, separator), account);
		if (batch.size === 100) {
			cutoff ??= await matrixLoginCutoff();
			if (!(await reconcileBatch(batch, serverName, cutoff))) complete = false;
			batch.clear();
		}
	}
	if (batch.size && !(await reconcileBatch(batch, serverName, cutoff ?? (await matrixLoginCutoff())))) complete = false;
	if (!uid && complete) lastRetirementSweep.setToCurrentTime();
}
