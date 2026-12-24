import { Message, Room, ClientSafeError } from '@rocket.chat/core-services';
import type { IUser, MessageTypesValues } from '@rocket.chat/core-typings';
import { isRoomNativeFederated } from '@rocket.chat/core-typings';
import { Integrations, Rooms, Subscriptions } from '@rocket.chat/models';
import type { Document, UpdateResult } from 'mongodb';

import { callbacks } from '../../callbacks';
import { getHiddenSystemMessages } from '../../messaging/getHiddenSystemMessages';
import { notifyOnIntegrationChangedByChannels, notifyOnSubscriptionChangedByRoomId } from '../../notifyListener';
import { checkUsernameAvailability } from '../../users/checkUsernameAvailability';
import { getValidRoomName } from '../../utils/lib/getValidRoomName';
import { roomCoordinator } from '../roomCoordinator';
import { settings } from '../../../settings';

const updateFName = async (rid: string, displayName: string): Promise<(UpdateResult | Document)[]> => {
	const responses = await Promise.all([Rooms.setFnameById(rid, displayName), Subscriptions.updateFnameByRoomId(rid, displayName)]);

	if (responses[1]?.modifiedCount) {
		void notifyOnSubscriptionChangedByRoomId(rid);
	}

	return responses;
};

const updateRoomName = async (rid: string, displayName: string, slugifiedRoomName: string, shouldAlert: boolean) => {
	// Check if the name is available
	if (!(await checkUsernameAvailability(slugifiedRoomName, 'room'))) {
		throw new ClientSafeError('error-duplicate-handle', `A room, team or user with name '${slugifiedRoomName}' already exists`, {
			function: 'RocketChat.updateRoomName',
			handle: slugifiedRoomName,
		});
	}

	const responses = await Promise.all([
		Rooms.setNameById(rid, slugifiedRoomName, displayName),
		Subscriptions.updateNameAndAlertByRoomId(rid, slugifiedRoomName, displayName, shouldAlert),
	]);

	if (responses[1]?.modifiedCount) {
		void notifyOnSubscriptionChangedByRoomId(rid);
	}

	return responses;
};

export async function saveRoomName(
	rid: string,
	displayName: string | undefined,
	user: IUser,
	sendMessage = true,
): Promise<string | undefined> {
	const room = await Rooms.findOneById(rid);
	if (!room) {
		throw new ClientSafeError('error-invalid-room', 'Invalid room', {
			function: 'RocketChat.saveRoomdisplayName',
		});
	}

	if (roomCoordinator.getRoomDirectives(room.t).preventRenaming()) {
		throw new ClientSafeError('error-not-allowed', 'Not allowed', {
			function: 'RocketChat.saveRoomdisplayName',
		});
	}

	await Room.beforeNameChange(room);

	if (isRoomNativeFederated(room)) {
		displayName = `${displayName}:${room.federation.origin}`;
	}

	if (displayName === room.name) {
		return;
	}

	if (!displayName?.trim()) {
		return;
	}

	const shouldAlert =
		sendMessage &&
		!getHiddenSystemMessages(room, settings.get<MessageTypesValues[]>('Hide_System_Messages')).includes('r');
	const isDiscussion = Boolean(room?.prid);

	const slugifiedRoomName = isDiscussion || isRoomNativeFederated(room) ? displayName : await getValidRoomName(displayName, rid);

	let update;

	if (isDiscussion || isRoomNativeFederated(room)) {
		update = await updateFName(rid, displayName);
	} else {
		update = await updateRoomName(rid, displayName, slugifiedRoomName, shouldAlert);
	}

	if (!update) {
		return;
	}

	if (room.name && !isDiscussion) {
		await Integrations.updateRoomName(room.name, slugifiedRoomName);
		void notifyOnIntegrationChangedByChannels([slugifiedRoomName]);
	}

	if (sendMessage) {
		await Message.saveSystemMessage('r', rid, displayName, user);
	}

	await callbacks.run('afterRoomNameChange', { room, name: displayName, oldName: room.name, user });
	return displayName;
}
