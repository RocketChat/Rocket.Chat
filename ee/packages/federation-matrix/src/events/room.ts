import { Room, api } from '@rocket.chat/core-services';
import type { IMatrixRoomEncryption, IRoom } from '@rocket.chat/core-typings';
import { federationSDK, roomIdSchema, type PduForType, type PersistentEventBase } from '@rocket.chat/federation-sdk';
import { Rooms, Users } from '@rocket.chat/models';

import { getUsernameServername } from '../helpers/getUsernameServername';

export function roomEncryption({ algorithm, rotation_period_ms, rotation_period_msgs }: IMatrixRoomEncryption): IMatrixRoomEncryption {
	return {
		algorithm,
		...(rotation_period_ms !== undefined && { rotation_period_ms }),
		...(rotation_period_msgs !== undefined && { rotation_period_msgs }),
	};
}

type RoomState = ReadonlyMap<string, PersistentEventBase>;

type EncryptionContent = PduForType<'m.room.encryption'>['content'];

export function hasPrivateMegolmMembership(type: IRoom['t'], state: RoomState, userId: string): boolean {
	const rule = state.get('m.room.join_rules:')?.getJoinRule();
	const privateRoom = type === 'p' ? rule === 'invite' : type === 'd' && (!rule || rule === 'invite' || rule === 'private');
	return (
		privateRoom &&
		state.has('m.room.create:') &&
		state.get('m.room.encryption:')?.getContent<EncryptionContent>().algorithm === 'm.megolm.v1.aes-sha2' &&
		state.get(`m.room.member:${userId}`)?.getMembership() === 'join'
	);
}

export async function syncRoomEncryption(
	roomId: string,
	source?: { invite: IMatrixRoomEncryption } | { state: RoomState },
): Promise<IRoom | null> {
	const stripped = source && 'invite' in source;
	const encryption = stripped
		? source.invite
		: (source?.state ?? (await federationSDK.getLatestRoomState(roomIdSchema.parse(roomId))))
				.get('m.room.encryption:')
				?.getContent<EncryptionContent>();
	if (!encryption) {
		// Incomplete state must not turn a previously encrypted room into a clear one.
		return null;
	}

	// Stripped state can fill an invitation, but cannot supersede resolved room state.
	const updated = await Rooms.findOneAndSetMatrixEncryption(roomId, roomEncryption(encryption), Boolean(stripped));
	if (updated) {
		await api.broadcast('watch.rooms', { clientAction: 'updated', room: updated });
	}
	return updated;
}

export function room() {
	federationSDK.eventEmitterService.on('homeserver.matrix.encryption', async ({ event }) => {
		await syncRoomEncryption(event.room_id);
	});

	federationSDK.eventEmitterService.on('homeserver.matrix.room.name', async ({ event }) => {
		const {
			room_id: roomId,
			content: { name },
			sender: userId,
		} = event;

		const localRoomId = await Rooms.findOne({ 'federation.mrid': roomId }, { projection: { _id: 1 } });
		if (!localRoomId) {
			throw new Error(`mapped room not found: ${roomId}`);
		}

		const localUserId = await Users.findOneByUsername(userId, { projection: { _id: 1 } });
		if (!localUserId) {
			throw new Error(`mapped user not found: ${userId}`);
		}

		await Room.saveRoomName(localRoomId._id, localUserId._id, name);
	});

	federationSDK.eventEmitterService.on('homeserver.matrix.room.topic', async ({ event }) => {
		const {
			room_id: roomId,
			content: { topic },
			sender: userId,
		} = event;

		const localRoomId = await Rooms.findOne({ 'federation.mrid': roomId }, { projection: { _id: 1 } });
		if (!localRoomId) {
			throw new Error('mapped room not found');
		}

		const localUser = await Users.findOneByUsername(userId, { projection: { _id: 1, federation: 1, federated: 1 } });
		if (!localUser) {
			throw new Error('mapped user not found');
		}

		await Room.saveRoomTopic(localRoomId._id, topic, {
			_id: localUser._id,
			username: userId,
			federation: localUser.federation,
			federated: localUser.federated,
		});
	});

	federationSDK.eventEmitterService.on('homeserver.matrix.room.role', async (data) => {
		const { room_id: roomId, user_id: userId, sender_id: senderId, role } = data;

		const localRoomId = await Rooms.findOne({ 'federation.mrid': roomId }, { projection: { _id: 1 } });
		if (!localRoomId) {
			throw new Error('mapped room not found');
		}

		const serverName = federationSDK.getConfig('serverName');

		const [allegedUsernameLocal, , allegedUserLocalIsLocal] = getUsernameServername(userId, serverName);
		const localUserId = allegedUserLocalIsLocal && (await Users.findOneByUsername(allegedUsernameLocal, { projection: { _id: 1 } }));

		if (!allegedUserLocalIsLocal) {
			return;
		}

		if (!localUserId) {
			throw new Error('mapped user not found');
		}

		const [senderUsername, , senderIsLocal] = getUsernameServername(senderId, serverName);

		if (senderIsLocal) {
			return;
		}

		const localSenderId = await Users.findOneByUsername(senderUsername, { projection: { _id: 1 } });
		if (!localSenderId) {
			throw new Error('mapped user not found');
		}

		await Room.addUserRoleRoomScoped(localSenderId._id, localUserId._id, localRoomId._id, role);
	});
}
