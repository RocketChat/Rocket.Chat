import { AbacContractError, AbacErrorCode } from '@rocket.chat/abac';
import type { IAppServerOrchestrator } from '@rocket.chat/apps';
import type { IMessage, IMessageRaw } from '@rocket.chat/apps-engine/definition/messages';
import type { IRoom, IRoomRaw } from '@rocket.chat/apps-engine/definition/rooms';
import { RoomType } from '@rocket.chat/apps-engine/definition/rooms';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';
import type { GetMessagesOptions, GetRoomsFilters, GetRoomsOptions } from '@rocket.chat/apps/dist/server/bridges/RoomBridge';
import { RoomBridge, suppliesAbacAttributes } from '@rocket.chat/apps/dist/server/bridges/RoomBridge';
import { Room } from '@rocket.chat/core-services';
import type {
	IAbacAttributeDefinition,
	ISubscription,
	IUser as ICoreUser,
	IRoom as ICoreRoom,
	IMessage as ICoreMessage,
	MinimalApp,
} from '@rocket.chat/core-typings';
import { isRoomNativeFederated } from '@rocket.chat/core-typings';
import { Integrations, Subscriptions, Users, Rooms, Messages } from '@rocket.chat/models';
import { ajv } from '@rocket.chat/rest-typings';
import type { FindOptions, Sort } from 'mongodb';

import { callbacks } from '../../../lib/callbacks';
import {
	notifyOnIntegrationChangedByChannels,
	notifyOnRoomChangedById,
	notifyOnSubscriptionChangedByRoomId,
} from '../../../lib/notifyListener';
import { addUserToRoom } from '../../../lib/rooms/addUserToRoom';
import { deleteRoom } from '../../../lib/rooms/deleteRoom';
import { removeUserFromRoom } from '../../../lib/rooms/removeUserFromRoom';
import { createDirectMessage } from '../../../meteor-methods/messages/createDirectMessage';
import { createDiscussion } from '../../../meteor-methods/messages/createDiscussion';
import { createChannelMethod } from '../../../meteor-methods/rooms/createChannel';
import { createPrivateGroupMethod } from '../../../meteor-methods/rooms/createPrivateGroup';
import { settings } from '../../../settings';

const isAttributeDefinitionList = ajv.compile<IAbacAttributeDefinition[]>({
	type: 'array',
	items: {
		type: 'object',
		properties: {
			key: { type: 'string' },
			values: { type: 'array', items: { type: 'string' } },
		},
		required: ['key', 'values'],
	},
});

const hasUniqueKeys = (attributes: IAbacAttributeDefinition[]): boolean =>
	new Set(attributes.map(({ key }) => key)).size === attributes.length;

const rawRoomProjection: FindOptions<ICoreRoom>['projection'] = {
	_id: 1,
	fname: 1,
	name: 1,
	usernames: 1,
	members: 1,
	uids: 1,
	default: 1,
	ro: 1,
	sysMes: 1,
	msgs: 1,
	ts: 1,
	_updatedAt: 1,
	closedAt: 1,
	lm: 1,
	description: 1,
	customFields: 1,
	prid: 1,
	teamId: 1,
	teamMain: 1,
	federated: 1,
	federation: 1,
	livechatData: 1,
	waitingResponse: 1,
	open: 1,
	source: 1,
	closer: 1,
	t: 1,
	u: 1,
	v: 1,
	contactId: 1,
	departmentId: 1,
	closedBy: 1,
	servedBy: 1,
	responseBy: 1,
};

type PendingRoomRename = {
	previousRoom: ICoreRoom;
	subscriptionsPending: boolean;
	integrationsOldName?: string;
	callbackPending: boolean;
};

export class AppRoomBridge extends RoomBridge {
	private readonly pendingRenames = new Map<string, PendingRoomRename>();

	constructor(private readonly orch: IAppServerOrchestrator) {
		super();
	}

	protected async create(room: IRoom, members: Array<string>, appId: string): Promise<string> {
		this.orch.debugLog(`The App ${appId} is creating a new room.`, room);

		const rcRoom = await this.orch.getConverters()?.get('rooms').convertAppRoom(room);
		const abacAttributes = suppliesAbacAttributes(room) ? room.abacAttributes : undefined;

		if (abacAttributes && (!isAttributeDefinitionList(abacAttributes) || !hasUniqueKeys(abacAttributes))) {
			throw new AbacContractError(AbacErrorCode.InvalidAttributes, { cause: AbacErrorCode.InvalidAttributeValues });
		}

		if (abacAttributes && !settings.get('ABAC_Enabled')) {
			throw new AbacContractError(AbacErrorCode.NotEnabled);
		}

		if (abacAttributes && room.type !== RoomType.PRIVATE_GROUP) {
			throw new AbacContractError(AbacErrorCode.AttributesPrivateRoomsOnly);
		}

		switch (room.type) {
			case RoomType.CHANNEL:
				return this.createChannel(room.creator.id, rcRoom, members);
			case RoomType.PRIVATE_GROUP:
				return this.createPrivateGroup(room.creator.id, rcRoom, members, abacAttributes, {
					_id: appId,
					name: this.orch.getManager()?.getOneById(appId)?.getName(),
				});
			case RoomType.DIRECT_MESSAGE:
				return this.createDirectMessage(room.creator.id, members);
			default:
				throw new Error('Only channels, private groups and direct messages can be created.');
		}
	}

	private prepareExtraData(room: Record<string, any>): Record<string, unknown> {
		const extraData = Object.assign({}, room);
		delete extraData.name;
		delete extraData.t;
		delete extraData.ro;
		delete extraData.customFields;

		return extraData;
	}

	private async createChannel(userId: string, room: ICoreRoom, members: string[]): Promise<string> {
		return (await createChannelMethod(userId, room.name || '', members, room.ro, room.customFields, this.prepareExtraData(room))).rid;
	}

	private async createDirectMessage(userId: string, members: string[]): Promise<string> {
		return (await createDirectMessage(members, userId)).rid;
	}

	private async createPrivateGroup(
		userId: string,
		room: ICoreRoom,
		members: string[],
		abacAttributes: IAbacAttributeDefinition[] | undefined,
		app: MinimalApp,
	): Promise<string> {
		const user = await Users.findOneById(userId);
		if (!user) {
			throw new Error('Invalid user');
		}
		return (
			await createPrivateGroupMethod(
				user,
				room.name || '',
				members,
				room.ro,
				room.customFields,
				this.prepareExtraData(room),
				false,
				abacAttributes,
				{ creator: user._id, app },
			)
		).rid;
	}

	protected async getById(roomId: string, appId: string): Promise<IRoom> {
		this.orch.debugLog(`The App ${appId} is getting the roomById: "${roomId}"`);

		// #TODO: #AppsEngineTypes - Remove explicit types and typecasts once the apps-engine definition/implementation mismatch is fixed.
		const promise: Promise<IRoom | undefined> = this.orch.getConverters()?.get('rooms').convertById(roomId);
		return promise as Promise<IRoom>;
	}

	protected async getByName(roomName: string, appId: string): Promise<IRoom> {
		this.orch.debugLog(`The App ${appId} is getting the roomByName: "${roomName}"`);

		// #TODO: #AppsEngineTypes - Remove explicit types and typecasts once the apps-engine definition/implementation mismatch is fixed.
		const promise: Promise<IRoom | undefined> = this.orch.getConverters()?.get('rooms').convertByName(roomName);
		return promise as Promise<IRoom>;
	}

	protected async getCreatorById(roomId: string, appId: string): Promise<IUser | undefined> {
		this.orch.debugLog(`The App ${appId} is getting the room's creator by id: "${roomId}"`);

		const room = await Rooms.findOneById(roomId);

		if (!room?.u?._id) {
			return undefined;
		}

		return this.orch.getConverters()?.get('users').convertById(room.u._id);
	}

	protected async getCreatorByName(roomName: string, appId: string): Promise<IUser | undefined> {
		this.orch.debugLog(`The App ${appId} is getting the room's creator by name: "${roomName}"`);

		const room = await Rooms.findOneByName(roomName, {});

		if (!room?.u?._id) {
			return undefined;
		}

		return this.orch.getConverters()?.get('users').convertById(room.u._id);
	}

	protected async getMessages(roomId: string, options: GetMessagesOptions, appId: string): Promise<IMessageRaw[]> {
		this.orch.debugLog(`The App ${appId} is getting the messages of the room: "${roomId}" with options:`, options);

		const { limit, skip = 0, sort: _sort, showThreadMessages } = options;

		const messageConverter = this.orch.getConverters()?.get('messages');
		if (!messageConverter) {
			throw new Error('Message converter not found');
		}

		const threadFilterQuery = showThreadMessages ? {} : { tmid: { $exists: false } };

		// We support only one field for now
		const sort: Sort | undefined = _sort?.createdAt ? { ts: _sort.createdAt } : undefined;

		const messageQueryOptions: FindOptions<ICoreMessage> = {
			limit,
			skip,
			sort,
		};

		const query = {
			rid: roomId,
			_hidden: { $ne: true },
			t: { $exists: false },
			...threadFilterQuery,
		};

		const cursor = Messages.find(query, messageQueryOptions);

		const messagePromises: Promise<IMessageRaw>[] = await cursor.map((message) => messageConverter.convertMessageRaw(message)).toArray();

		return Promise.all(messagePromises);
	}

	protected async getMembers(roomId: string, appId: string): Promise<Array<IUser>> {
		this.orch.debugLog(`The App ${appId} is getting the room's members by room id: "${roomId}"`);
		const subscriptions = Subscriptions.findByRoomId(roomId, {});
		// #TODO: #AppsEngineTypes - Remove explicit types and typecasts once the apps-engine definition/implementation mismatch is fixed.
		const promises: Promise<(IUser | undefined)[]> = Promise.all(
			(await subscriptions.toArray()).map((sub: ISubscription) => this.orch.getConverters()?.get('users').convertById(sub.u?._id)),
		);

		return promises as Promise<IUser[]>;
	}

	protected async getAllRooms(filters: GetRoomsFilters = {}, options: GetRoomsOptions = {}, appId: string): Promise<Array<IRoomRaw>> {
		this.orch.debugLog(`The App ${appId} is getting all rooms with options`, options);

		const { limit = 100, skip = 0 } = options;

		const findOptions: FindOptions<ICoreRoom> = {
			sort: { ts: -1 },
			skip,
			limit: Math.min(limit, 100),
			projection: rawRoomProjection,
		};

		const { types, discussions, teams } = filters;

		const rooms: IRoomRaw[] = [];

		const roomConverter = this.orch.getConverters()?.get('rooms');
		if (!roomConverter) {
			throw new Error('Room converter not found');
		}

		for await (const room of Rooms.findAllByTypesAndDiscussionAndTeam({ types, discussions, teams }, findOptions)) {
			const converted = await roomConverter.convertRoomRaw(room);
			if (converted) {
				rooms.push(converted);
			}
		}

		return rooms;
	}

	protected async getDirectByUsernames(usernames: Array<string>, appId: string): Promise<IRoom | undefined> {
		this.orch.debugLog(`The App ${appId} is getting direct room by usernames: "${usernames.join(',')}"`);
		const room = await Rooms.findDirectRoomContainingAllUsernames(usernames, {});
		if (!room) {
			return undefined;
		}
		return this.orch.getConverters()?.get('rooms').convertRoom(room);
	}

	private async handleRoomRename(pending: PendingRoomRename, targetRoom: ICoreRoom): Promise<void> {
		const updatedName = targetRoom.name;
		const updatedDisplayName = targetRoom.fname ?? targetRoom.name;
		let firstError: unknown;
		let hasError = false;
		const captureError = (error: unknown) => {
			if (!hasError) {
				hasError = true;
				firstError = error;
			}
		};

		if (pending.subscriptionsPending) {
			try {
				if (isRoomNativeFederated(targetRoom)) {
					if (updatedDisplayName) {
						await Subscriptions.updateFnameByRoomId(targetRoom._id, updatedDisplayName);
					}
				} else if (targetRoom.prid) {
					if (updatedName && updatedName !== pending.previousRoom.name) {
						await Subscriptions.updateNameAndAlertByRoomId(targetRoom._id, updatedName, updatedDisplayName ?? updatedName);
					} else if (updatedDisplayName) {
						await Subscriptions.updateFnameByRoomId(targetRoom._id, updatedDisplayName);
					}
				} else if (updatedName) {
					await Subscriptions.updateNameAndAlertByRoomId(targetRoom._id, updatedName, updatedDisplayName ?? updatedName);
				} else if (updatedDisplayName) {
					await Subscriptions.updateDisplayNameByRoomId(targetRoom._id, updatedDisplayName);
				}

				void notifyOnSubscriptionChangedByRoomId(targetRoom._id);
				pending.subscriptionsPending = false;
			} catch (error) {
				captureError(error);
			}
		}

		if (pending.integrationsOldName && updatedName && !targetRoom.prid && !isRoomNativeFederated(targetRoom)) {
			if (updatedName !== pending.integrationsOldName) {
				try {
					await Integrations.updateRoomName(pending.integrationsOldName, updatedName);
					void notifyOnIntegrationChangedByChannels([`#${updatedName}`]);
					pending.integrationsOldName = undefined;
				} catch (error) {
					captureError(error);
				}
			} else {
				pending.integrationsOldName = undefined;
			}
		}

		if (pending.callbackPending) {
			try {
				const actorId = pending.previousRoom.u?._id ?? targetRoom.u?._id;
				const user = actorId ? await Users.findOneById(actorId) : null;

				if (user && updatedDisplayName) {
					await callbacks.run('afterRoomNameChange', {
						room: pending.previousRoom,
						name: updatedDisplayName,
						oldName: pending.previousRoom.name ?? '',
						user,
					});
				}
				pending.callbackPending = false;
			} catch (error) {
				captureError(error);
			}
		}

		if (hasError) {
			throw firstError;
		}
	}

	protected async update(room: IRoom, members: Array<string> = [], appId: string): Promise<void> {
		this.orch.debugLog(`The App ${appId} is updating a room.`);

		const previousRoom = await Rooms.findOneById(room.id);
		if (!previousRoom) {
			throw new Error('Room id not found');
		}

		const rm = await this.orch.getConverters()?.get('rooms').convertAppRoom(room, true);

		const isRename =
			previousRoom.t !== 'd' &&
			Boolean((rm.name && rm.name !== previousRoom.name) || (rm.fname && rm.fname !== previousRoom.fname));
		const existingPending = this.pendingRenames.get(room.id);
		const hasNameFields = previousRoom.t !== 'd' && Boolean(rm.name || rm.fname);

		if (isRename) {
			await Room.beforeNameChange(previousRoom);
		}

		const updateResult = await Rooms.updateOne({ _id: room.id }, { $set: rm });

		if (!updateResult.matchedCount) {
			throw new Error('Room id not found');
		}

		let hasRenameError = false;
		let renameError: unknown;
		const pending: PendingRoomRename | undefined = isRename
			? {
					previousRoom: existingPending?.callbackPending ? existingPending.previousRoom : previousRoom,
					subscriptionsPending: true,
					integrationsOldName:
						existingPending?.integrationsOldName ??
						(Boolean(rm.name && rm.name !== previousRoom.name) &&
						Boolean(previousRoom.name) &&
						!previousRoom.prid &&
						!isRoomNativeFederated(previousRoom)
							? previousRoom.name
							: undefined),
					callbackPending: true,
				}
			: hasNameFields
				? existingPending
				: undefined;

		if (pending) {
			const targetRoom: ICoreRoom = {
				...previousRoom,
				...(rm.name && { name: rm.name }),
				...(rm.fname && { fname: rm.fname }),
			};

			try {
				await this.handleRoomRename(pending, targetRoom);
				this.pendingRenames.delete(room.id);
			} catch (error) {
				this.pendingRenames.set(room.id, pending);
				hasRenameError = true;
				renameError = error;
			}
		}

		void notifyOnRoomChangedById(room.id);

		try {
			for (const username of members) {
				const member = await Users.findOneByUsername(username, {});

				if (!member) {
					continue;
				}

				await addUserToRoom(room.id, member);
			}
		} catch (memberError) {
			if (!hasRenameError) {
				throw memberError;
			}
			this.orch.debugLog(`Failed to add members after room rename failure for "${room.id}".`, memberError);
		}

		if (hasRenameError) {
			throw renameError;
		}
	}

	protected async delete(roomId: string, appId: string): Promise<void> {
		this.orch.debugLog(`The App ${appId} is deleting a room.`);
		await deleteRoom(roomId);
		this.pendingRenames.delete(roomId);
	}

	protected async createDiscussion(
		room: IRoom,
		parentMessage: IMessage | undefined = undefined,
		reply: string | undefined = '',
		members: Array<string> = [],
		appId: string,
	): Promise<string> {
		this.orch.debugLog(`The App ${appId} is creating a new discussion.`, room);

		const rcRoom = await this.orch.getConverters()?.get('rooms').convertAppRoom(room);

		let rcMessage;
		if (parentMessage) {
			rcMessage = await this.orch.getConverters()?.get('messages').convertAppMessage(parentMessage);
		}

		if (!rcRoom.prid || !(await Rooms.findOneById(rcRoom.prid))) {
			throw new Error('There must be a parent room to create a discussion.');
		}

		// #TODO: #AppsEngineTypes - Remove explicit types and typecasts once the apps-engine definition/implementation mismatch is fixed.
		const discussion = {
			prid: rcRoom.prid,
			t_name: rcRoom.fname as string,
			pmid: rcMessage ? rcMessage._id : undefined,
			reply: reply && reply.trim() !== '' ? reply : undefined,
			users: members.length > 0 ? members : [],
		};

		const { rid } = await createDiscussion(room.creator.id, discussion);

		return rid;
	}

	protected getModerators(roomId: string, appId: string): Promise<IUser[]> {
		this.orch.debugLog(`The App ${appId} is getting room moderators for room id: ${roomId}`);
		return this.getUsersByRoomIdAndSubscriptionRole(roomId, 'moderator');
	}

	protected getOwners(roomId: string, appId: string): Promise<IUser[]> {
		this.orch.debugLog(`The App ${appId} is getting room owners for room id: ${roomId}`);
		return this.getUsersByRoomIdAndSubscriptionRole(roomId, 'owner');
	}

	protected getLeaders(roomId: string, appId: string): Promise<IUser[]> {
		this.orch.debugLog(`The App ${appId} is getting room leaders for room id: ${roomId}`);
		return this.getUsersByRoomIdAndSubscriptionRole(roomId, 'leader');
	}

	private async getUsersByRoomIdAndSubscriptionRole(roomId: string, role: string): Promise<IUser[]> {
		const subs = await Subscriptions.findByRoomIdAndRoles<{ uid: string }>(roomId, [role], {
			projection: { uid: '$u._id', _id: 0 },
		}).toArray();
		// Was this a bug?
		const users = await Users.findByIds(subs.map((user: { uid: string }) => user.uid)).toArray();
		const userConverter = this.orch.getConverters().get('users');
		return users.map((user: ICoreUser) => userConverter.convertToApp(user));
	}

	protected async getUnreadByUser(roomId: string, uid: string, options: GetMessagesOptions, appId: string): Promise<Array<IMessageRaw>> {
		this.orch.debugLog(`The App ${appId} is getting the unread messages for the user: "${uid}" in the room: "${roomId}"`);

		const messageConverter = this.orch.getConverters()?.get('messages');
		if (!messageConverter) {
			throw new Error('Message converter not found');
		}

		const subscription = await Subscriptions.findOneByRoomIdAndUserId(roomId, uid, { projection: { ls: 1 } });

		if (!subscription) {
			const errorMessage = `No subscription found for user with ID "${uid}" in room with ID "${roomId}". This means the user is not subscribed to the room.`;
			this.orch.debugLog(errorMessage);
			throw new Error('User not subscribed to room');
		}

		const lastSeen = subscription?.ls;
		if (!lastSeen) {
			return [];
		}

		const sort: Sort = options.sort?.createdAt ? { ts: options.sort.createdAt } : { ts: 1 };

		const cursor = Messages.findVisibleByRoomIdBetweenTimestampsNotContainingTypes(
			roomId,
			lastSeen,
			new Date(),
			[],
			{
				limit: options.limit,
				skip: options.skip,
				sort,
			},
			options.showThreadMessages,
		);

		const messages = await cursor.toArray();
		return Promise.all(messages.map((msg) => messageConverter.convertMessageRaw(msg)));
	}

	protected async getUserUnreadMessageCount(roomId: string, uid: string, appId: string): Promise<number> {
		this.orch.debugLog(`The App ${appId} is getting the unread messages count of the room: "${roomId}" for the user: "${uid}"`);

		const subscription = await Subscriptions.findOneByRoomIdAndUserId(roomId, uid, { projection: { ls: 1 } });

		if (!subscription) {
			const errorMessage = `No subscription found for user with ID "${uid}" in room with ID "${roomId}". This means the user is not subscribed to the room.`;
			this.orch.debugLog(errorMessage);
			throw new Error('User not subscribed to room');
		}

		const lastSeen = subscription?.ls;
		if (!lastSeen) {
			return 0;
		}

		return Messages.countVisibleByRoomIdBetweenTimestampsNotContainingTypes(roomId, lastSeen, new Date(), []);
	}

	protected async removeUsers(roomId: string, usernames: Array<string>, appId: string): Promise<void> {
		this.orch.debugLog(`The App ${appId} is removing users ${usernames.join(',')} from room id: ${roomId}`);
		if (!roomId) {
			throw new Error('roomId was not provided.');
		}

		const members = await Users.findUsersByUsernames(usernames, { limit: 50 }).toArray();
		await Promise.all(members.map((user) => removeUserFromRoom(roomId, user)));
	}
}
