import { Authorization, FederationMatrix } from '@rocket.chat/core-services';
import { EventRejectedError, federationSDK, roomIdSchema, syncRoomEncryption } from '@rocket.chat/federation-matrix';
import { userIdSchema } from '@rocket.chat/federation-sdk';

import { currentMatrixLogin } from '../../../server/lib/messages/matrixLogin';
import { getLiveMatrixUser } from '../lib/federation/matrixDeviceLifecycle';
import { getSubscribedMatrixRoom, matrixDeliveryEnabled } from './matrixDelivery';
import { matrixDeviceOwner, resolveMatrixDeviceRoom } from './matrixDeviceRoom';

const algorithm = 'm.megolm.v1.aes-sha2';
const enabling = new Map<string, Promise<void>>();

type Target = { rid: string; roomId: string };
type Outcome = 'forbidden' | 'unconfirmed' | { roomId: string; algorithm: typeof algorithm };

async function authorizedRoom(uid: string, sender: string, deviceId: string, { rid, roomId }: Target) {
	const [user, room] = await Promise.all([getLiveMatrixUser(uid, sender, deviceId), getSubscribedMatrixRoom(rid, uid)]);
	if (
		!user ||
		!room ||
		room.federation.mrid !== roomId ||
		room.archived ||
		room.broadcast ||
		room.teamMain ||
		room.prid ||
		room.xmppFederation
	) {
		return;
	}
	if (room.t === 'd' && room.usersCount !== 2) return;
	if (!(await FederationMatrix.canUserAccessFederation(user))) return;
	if (room.t === 'p' && !(await Authorization.hasAllPermission(uid, ['edit-room', 'toggle-room-e2e-encryption'], rid))) return;
	if ((await federationSDK.e2ee.status(sender, deviceId)) !== 'active') return;
	return room;
}

async function enable(uid: string, sender: string, deviceId: string, target: Target): Promise<Outcome> {
	const room = await authorizedRoom(uid, sender, deviceId, target);
	if (!room) return 'forbidden';
	const { rid, roomId } = target;
	const mrid = roomIdSchema.parse(roomId);
	let state = await federationSDK.getLatestRoomState(mrid);
	const context = resolveMatrixDeviceRoom(sender, room, state, 'info');
	if (!context || !matrixDeliveryEnabled()) return 'forbidden';
	if (room.t === 'd' && (room.usersCount > 2 || context.peers.length > 2)) return 'forbidden';

	if (!context.encryption) {
		// The homeserver authorizes the actual member, never a service account or a caller-supplied sender.
		try {
			await federationSDK.sendStateEvent(mrid, 'm.room.encryption', '', { algorithm }, userIdSchema.parse(sender));
		} catch (error) {
			if (error instanceof EventRejectedError) return 'forbidden';
			throw error;
		}
		state = await federationSDK.getLatestRoomState(mrid);
		if (!state.has('m.room.encryption:')) return 'unconfirmed';
	}

	// A committed transition must protect the room even if the actor has since left.
	if (!room.federation.encryption) {
		const projected = (await syncRoomEncryption(roomId, { state })) ?? (await getSubscribedMatrixRoom(rid, uid));
		if (projected?._id !== rid || projected.federation?.mrid !== roomId || projected.federation.encryption?.algorithm !== algorithm) {
			return 'unconfirmed';
		}
	}
	if (!context.encryption && !resolveMatrixDeviceRoom(sender, room, state, 'info')?.encryption) return 'unconfirmed';
	return { roomId, algorithm };
}

/** Concurrent confirmations must recheck the resolved state and their own authorization before writing. */
export async function enableMatrixEncryption(uid: string, username: string | undefined, token: string, target: Target): Promise<Outcome> {
	if (!matrixDeliveryEnabled()) return 'forbidden';
	const current = await currentMatrixLogin(uid, token);
	if (!current || current.username !== username) return 'forbidden';
	const { deviceId } = current;
	const sender = matrixDeviceOwner(username, federationSDK.getConfig('serverName'), deviceId, deviceId);
	if (!sender || (current.login.matrixDevice && current.login.matrixDevice.userId !== sender)) return 'forbidden';

	const prior = enabling.get(target.roomId);
	const { promise, resolve } = Promise.withResolvers<void>();
	enabling.set(target.roomId, promise);
	try {
		if (prior) await prior;
		return await enable(uid, sender, deviceId, target);
	} finally {
		resolve();
		if (enabling.get(target.roomId) === promise) enabling.delete(target.roomId);
	}
}
