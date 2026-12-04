import { AbacContractError } from '@rocket.chat/abac';
import { Apps, AppEvents } from '@rocket.chat/apps';
import { AppsEngineException } from '@rocket.chat/apps-engine/definition/exceptions';
import { Message, Team, Room, ClientSafeError, isClientSafeError } from '@rocket.chat/core-services';
import { isBannedSubscription, isRoomNativeFederated, type IRoom, type IUser } from '@rocket.chat/core-typings';
import { Subscriptions, Users, Rooms } from '@rocket.chat/models';

import { RoomMemberActions } from '../../../definition/IRoomTypeConfig';
import { callbacks } from '../callbacks';
import { roomCoordinator } from './roomCoordinator';
import { beforeAddUserToRoom as beforeAddUserToRoomPatch } from '../../hooks/rooms/beforeAddUserToRoom';
import { settings } from '../../settings';
import { beforeAddUserToRoom } from '../callbacks/beforeAddUserToRoom';
import { notifyOnRoomChangedById, notifyOnSubscriptionChanged } from '../notifyListener';

const runBeforeAddUserToRoomHooks = async (userToBeAdded: IUser, room: IRoom, inviter?: Pick<IUser, '_id' | 'username'>) => {
	try {
		const inviterUser = inviter && ((await Users.findOneById(inviter._id)) || undefined);
		// Not "duplicated": we're moving away from callbacks so this is a patch function. We should migrate the next one to be a patch or use this same patch, instead of calling both
		await beforeAddUserToRoomPatch([userToBeAdded.username], room, inviterUser);
		await beforeAddUserToRoom.run({ user: userToBeAdded, inviter: inviterUser }, room);
	} catch (error) {
		if (error instanceof AbacContractError || isClientSafeError(error)) {
			throw error;
		}
		throw new ClientSafeError((error as any)?.message);
	}
};

type AddUserToRoomOptions = {
	skipSystemMessage?: boolean;
	skipAlertSound?: boolean;
	createAsHidden?: boolean;
};

export type PreparedRoomAddition = {
	room: IRoom;
	userToBeAdded: IUser;
	inviter?: Pick<IUser, '_id' | 'username'>;
	now: Date;
};

/**
 * Runs every check and before-add hook that can refuse adding the user to the room, without adding them.
 * Resolves to undefined when the user is left out on purpose: the room type lets them neither join nor be invited,
 * or the room is federated and the federation hooks send the invite themselves.
 * Caution - It does not validate whether the inviter may add users to the room
 */
export const prepareRoomAddition = async (
	rid: string,
	user: Pick<IUser, '_id' | 'username'>,
	inviter?: Pick<IUser, '_id' | 'username'>,
): Promise<PreparedRoomAddition | undefined> => {
	const now = new Date();
	const room = await Rooms.findOneById(rid);

	if (!room) {
		throw new ClientSafeError('error-invalid-room', 'Invalid room', {
			method: 'addUserToRoom',
		});
	}

	const userToBeAdded = await Users.findOneById(user._id);
	const roomDirectives = roomCoordinator.getRoomDirectives(room.t);

	if (!userToBeAdded) {
		throw new ClientSafeError('user-not-found');
	}

	if (
		!(await roomDirectives.allowMemberAction(room, RoomMemberActions.JOIN, userToBeAdded._id)) &&
		!(await roomDirectives.allowMemberAction(room, RoomMemberActions.INVITE, userToBeAdded._id))
	) {
		return;
	}

	await runBeforeAddUserToRoomHooks(userToBeAdded, room, inviter);

	// TODO: are we calling this twice?

	await callbacks.run('beforeAddedToRoom', { user: userToBeAdded, inviter });

	try {
		await Apps.self?.triggerEvent(AppEvents.IPreRoomUserJoined, room, userToBeAdded, inviter);
	} catch (error: any) {
		if (error.name === AppsEngineException.name) {
			throw new ClientSafeError('error-app-prevented', error.message);
		}

		throw error;
	}

	// for federation rooms we stop here since everything else will be handled by the federation invite flow
	if (isRoomNativeFederated(room)) {
		return;
	}

	// TODO: are we calling this twice?
	if (room.t === 'c' || room.t === 'p' || room.t === 'l') {
		// Add a new event, with an optional inviter
		await callbacks.run('beforeAddedToRoom', { user: userToBeAdded, inviter }, room);

		// Keep the current event
		await callbacks.run('beforeJoinRoom', userToBeAdded, room);
	}

	return { room, userToBeAdded, inviter, now };
};

/**
 * Adds a user that prepareRoomAddition accepted, without running its checks again.
 */
export const completeRoomAddition = async (
	{ room, userToBeAdded, inviter, now }: PreparedRoomAddition,
	{ skipSystemMessage, skipAlertSound, createAsHidden = false }: AddUserToRoomOptions = {},
): Promise<boolean> => {
	const rid = room._id;
	const subscription = await Subscriptions.findOneByRoomIdAndUserId(rid, userToBeAdded._id);
	if (subscription) {
		if (!isBannedSubscription(subscription)) {
			return true;
		}

		const deletedSub = await Subscriptions.removeByRoomIdAndUserId(rid, userToBeAdded._id);
		if (!deletedSub) {
			return true;
		}
		void notifyOnSubscriptionChanged(deletedSub, 'removed');

		if (!skipSystemMessage && inviter) {
			await Message.saveSystemMessage('user-unbanned', rid, userToBeAdded.username ?? '', inviter, { ts: now });
		}
	}

	await Room.createUserSubscription({
		room,
		ts: now,
		inviter,
		userToBeAdded,
		createAsHidden,
		skipAlertSound,
		skipSystemMessage,
	});

	if (room.t === 'c' || room.t === 'p') {
		process.nextTick(async () => {
			// Add a new event, with an optional inviter
			await callbacks.run('afterAddedToRoom', { user: userToBeAdded, inviter }, room);

			// Keep the current event
			await callbacks.run('afterJoinRoom', userToBeAdded, room);

			void Apps.self?.triggerEvent(AppEvents.IPostRoomUserJoined, room, userToBeAdded, inviter);
		});
	}

	if (room.teamMain && room.teamId) {
		// if user is joining to main team channel, create a membership
		await Team.addMember(inviter || userToBeAdded, userToBeAdded._id, room.teamId);
	}

	if (room.encrypted && settings.get('E2E_Enable') && userToBeAdded.e2e?.public_key) {
		await Rooms.addUserIdToE2EEQueueByRoomIds([room._id], userToBeAdded._id);
	}

	void notifyOnRoomChangedById(rid);
	return true;
};

/**
 * This function adds user to the given room.
 * Caution - It does not validates if the user has permission to join room
 */
export const addUserToRoom = async (
	rid: string,
	user: Pick<IUser, '_id' | 'username'>,
	inviter?: Pick<IUser, '_id' | 'username'>,
	options: AddUserToRoomOptions = {},
): Promise<boolean | undefined> => {
	const addition = await prepareRoomAddition(rid, user, inviter);
	if (!addition) {
		return;
	}

	return completeRoomAddition(addition, options);
};
