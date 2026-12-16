import type { IRoomRead } from '@rocket.chat/apps-engine/definition/accessors';
import type { IMessageRaw } from '@rocket.chat/apps-engine/definition/messages';
import type { IRoom, IRoomRaw } from '@rocket.chat/apps-engine/definition/rooms';
import {
	type GetMessagesOptions,
	type GetRoomsFilters,
	type GetRoomsOptions,
	GetMessagesSortableFields,
} from '@rocket.chat/apps-engine/definition/rooms/IGetMessagesOptions';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import type { HostClient } from '../../host';

export class RoomRead implements IRoomRead {
	constructor(private readonly host: HostClient) {}

	public getById(id: string): Promise<IRoom> {
		return this.host.request('room.getById', { roomId: id });
	}

	public getCreatorUserById(id: string): Promise<IUser> {
		return this.host.request('room.getCreatorById', { roomId: id });
	}

	public getByName(name: string): Promise<IRoom> {
		return this.host.request('room.getByName', { roomName: name });
	}

	public getCreatorUserByName(name: string): Promise<IUser> {
		return this.host.request('room.getCreatorByName', { roomName: name });
	}

	public getMessages(roomId: string, options: Partial<GetMessagesOptions> = {}): Promise<IMessageRaw[]> {
		if (typeof options.limit !== 'undefined' && (!Number.isFinite(options.limit) || options.limit > 100)) {
			throw new Error(`Invalid limit provided. Expected number <= 100, got ${options.limit}`);
		}

		options.limit ??= 100;
		options.showThreadMessages ??= true;

		if (options.sort) {
			this.validateSort(options.sort);
		}

		return this.host.request('room.getMessages', { roomId, options: options as GetMessagesOptions });
	}

	public getMembers(roomId: string): Promise<Array<IUser>> {
		return this.host.request('room.getMembers', { roomId });
	}

	public getAllRooms(filters: GetRoomsFilters = {}, { limit = 100, skip = 0 }: GetRoomsOptions = {}): Promise<Array<IRoomRaw> | undefined> {
		if (!Number.isFinite(limit) || limit <= 0 || limit > 100) {
			throw new Error(`Invalid limit provided. Expected number between 1 and 100, got ${limit}`);
		}

		if (!Number.isFinite(skip) || skip < 0) {
			throw new Error(`Invalid skip provided. Expected number >= 0, got ${skip}`);
		}

		return this.host.request('room.getAllRooms', { filters, options: { limit, skip } });
	}

	public getDirectByUsernames(usernames: Array<string>): Promise<IRoom> {
		return this.host.request('room.getDirectByUsernames', { usernames });
	}

	public getModerators(roomId: string): Promise<Array<IUser>> {
		return this.host.request('room.getModerators', { roomId });
	}

	public getOwners(roomId: string): Promise<Array<IUser>> {
		return this.host.request('room.getOwners', { roomId });
	}

	public getLeaders(roomId: string): Promise<Array<IUser>> {
		return this.host.request('room.getLeaders', { roomId });
	}

	public async getUnreadByUser(roomId: string, uid: string, options: Partial<GetMessagesOptions> = {}): Promise<IMessageRaw[]> {
		const { limit = 100, sort = { createdAt: 'asc' }, skip = 0, showThreadMessages = true } = options;

		if (typeof roomId !== 'string' || roomId.trim().length === 0) {
			throw new Error('Invalid roomId: must be a non-empty string');
		}

		if (!Number.isFinite(limit) || limit <= 0 || limit > 100) {
			throw new Error(`Invalid limit provided. Expected number between 1 and 100, got ${limit}`);
		}

		this.validateSort(sort);

		const completeOptions: GetMessagesOptions = { limit, sort, skip, showThreadMessages };

		return this.host.request('room.getUnreadByUser', { roomId, uid, options: completeOptions });
	}

	public getUserUnreadMessageCount(roomId: string, uid: string): Promise<number> {
		return this.host.request('room.getUserUnreadMessageCount', { roomId, uid });
	}

	// If there are any invalid fields or values, throw
	private validateSort(sort: Record<string, unknown>) {
		Object.entries(sort).forEach(([key, value]) => {
			if (!GetMessagesSortableFields.includes(key as (typeof GetMessagesSortableFields)[number])) {
				throw new Error(`Invalid key "${key}" used in sort. Available keys for sorting are ${GetMessagesSortableFields.join(', ')}`);
			}

			if (value !== 'asc' && value !== 'desc') {
				throw new Error(`Invalid sort direction for field "${key}". Expected "asc" or "desc", got ${JSON.stringify(value)}`);
			}
		});
	}
}
