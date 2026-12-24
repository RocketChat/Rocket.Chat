import { ClientSafeError, Room } from '@rocket.chat/core-services';
import type { IOmnichannelRoom, IRoom, IUser, RoomType } from '@rocket.chat/core-typings';
import type { ServerMethods } from '@rocket.chat/ddp-client';
import { Rooms } from '@rocket.chat/models';
import { Meteor } from 'meteor/meteor';
import _ from 'underscore';

import { roomFields } from '../../../lib/publishFields';
import { canAccessRoomAsync } from '../../lib/authorization';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { methodDeprecationLogger } from '../../lib/deprecationWarningLogger';
import { roomCoordinator } from '../../lib/rooms/roomCoordinator';
import { settings } from '../../settings';

type PublicRoomField = keyof typeof roomFields;
type PublicRoom = Pick<IRoom, PublicRoomField & keyof IRoom> & Pick<IOmnichannelRoom, PublicRoomField & keyof IOmnichannelRoom>;

declare module '@rocket.chat/ddp-client' {
	interface ServerMethods {
		'rooms/get'(updatedAt?: Date): IRoom[] | { update: IRoom[]; remove: IRoom[] };
		'getRoomByTypeAndName': (type: RoomType, name: string) => PublicRoom;
	}
}

const roomMap = (record: IRoom | IOmnichannelRoom) => {
	return _.pick(record, ...Object.keys(roomFields)) as PublicRoom;
};

export const roomsGetMethod = async (userId?: string | null, updatedAt?: Date): Promise<IRoom[] | { update: IRoom[]; remove: IRoom[] }> => {
	const options = { projection: roomFields };

	if (!userId) {
		if (settings.get('Accounts_AllowAnonymousRead')) {
			return Rooms.findByDefaultAndTypes(true, ['c'], options).toArray();
		}
		return [];
	}

	const rids = await Room.getUserRoomIds(userId);

	if (updatedAt instanceof Date) {
		return {
			update: await Rooms.findByIdsUpdatedAfter(rids, updatedAt, options).toArray(),
			remove: await Rooms.trashFindDeletedAfter(updatedAt, {}, { projection: { _id: 1, _deletedAt: 1 } }).toArray(),
		};
	}

	return Rooms.findByIds(rids, options).toArray();
};

export const getRoomByTypeAndName = async (user: IUser | null | undefined, type: RoomType, name: string): Promise<PublicRoom> => {
	if (!user && (!settings.get('Accounts_AllowAnonymousRead') || type !== 'c')) {
		throw new ClientSafeError('error-unauthenticated', 'Unauthenticated', {
			method: 'getRoomByTypeAndName',
		});
	}

	const roomFind = roomCoordinator.getRoomFind(type);

	const room = roomFind ? await roomFind(name, user?._id) : await Rooms.findByTypeAndNameOrId(type, name);

	if (!room) {
		throw new ClientSafeError('error-invalid-room', 'Invalid room', {
			method: 'getRoomByTypeAndName',
		});
	}

	if (
		user &&
		!(await canAccessRoomAsync(room, user, {
			includeInvitations: true,
		}))
	) {
		throw new ClientSafeError('error-no-permission', 'No permission', {
			method: 'getRoomByTypeAndName',
		});
	}

	if (settings.get('Store_Last_Message') && user && !(await hasPermissionAsync(user, 'preview-c-room'))) {
		delete room.lastMessage;
	}

	return roomMap(room);
};

Meteor.methods<ServerMethods>({
	async 'rooms/get'(updatedAt) {
		return roomsGetMethod(Meteor.userId(), updatedAt);
	},

	async 'getRoomByTypeAndName'(type, name) {
		methodDeprecationLogger.method('getRoomByTypeAndName', '10.0.0', '/v1/rooms.getByTypeAndName');
		if (typeof type !== 'string' || typeof name !== 'string' || !type || !name) {
			throw new ClientSafeError('error-invalid-room', 'Invalid room', {
				method: 'getRoomByTypeAndName',
			});
		}

		return getRoomByTypeAndName(await Meteor.userAsync(), type, name);
	},
});
