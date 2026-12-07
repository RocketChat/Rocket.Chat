import type { AtLeast, IRoom, ISubscription, IUser, MessageTypesValues, MinimalApp } from '@rocket.chat/core-typings';

export interface ISubscriptionExtraData {
	open: boolean;
	ls?: Date;
	prid?: string;
	roles?: string[];
}

export interface ICreateRoomOptions extends Partial<Record<string, boolean | string | ISubscriptionExtraData | MinimalApp>> {
	forceNew?: boolean;
	creator: string;
	subscriptionExtra?: ISubscriptionExtraData;
	app?: MinimalApp;
}

export interface ICreateRoomParams<T extends IRoom = IRoom> {
	type: IRoom['t'];
	name: IRoom['name'];
	members?: Array<string>; // member's usernames
	readOnly?: boolean;
	extraData?: Partial<T>;
	options?: ICreateRoomOptions;
}
export interface IRoomService {
	addMember(uid: string, rid: string): Promise<boolean>;
	create<T extends IRoom = IRoom>(uid: string, params: ICreateRoomParams<T>): Promise<IRoom & { skippedMembers?: string[] }>;
	createDirectMessage(data: { to: string; from: string }): Promise<{ rid: string }>;
	createDirectMessageWithMultipleUsers(members: string[], creatorId: string): Promise<{ rid: string }>;
	addUserToRoom(
		roomId: string,
		user: Pick<IUser, '_id'> | string,
		inviter?: Pick<IUser, '_id' | 'username'>,
		options?: {
			skipSystemMessage?: boolean;
			skipAlertSound?: boolean;
			createAsHidden?: boolean;
		},
	): Promise<boolean | undefined>;
	performUserRemoval(room: IRoom, user: IUser, options?: { byUser?: IUser }): Promise<void>;
	performUserBan(room: IRoom, user: IUser, byUser: IUser): Promise<void>;
	performUserUnban(room: IRoom, user: IUser, byUser: IUser): Promise<void>;
	performAcceptRoomInvite(room: IRoom, subscription: ISubscription, user: IUser): Promise<void>;
	revokeInvite(room: IRoom, user: IUser): Promise<void>;
	removeUserFromRoom(
		roomId: string,
		user: IUser,
		options?: {
			byUser?: Pick<IUser, '_id' | 'username'>;
			skipAppPreEvents?: boolean;
			customSystemMessage?: MessageTypesValues;
			skipSystemMessage?: boolean;
		},
	): Promise<void>;
	getValidRoomName(displayName: string, roomId?: string, options?: { allowDuplicates?: boolean }): Promise<string>;
	saveRoomTopic(
		roomId: string,
		roomTopic: string | undefined,
		user: Pick<IUser, 'username' | '_id' | 'federation' | 'federated'>,
		sendMessage?: boolean,
	): Promise<void>;
	getRouteLink(room: AtLeast<IRoom, '_id' | 't' | 'name'>): Promise<string | boolean>;
	join(param: { room: IRoom; user: Pick<IUser, '_id' | 'federated' | 'federation'>; joinCode?: string }): Promise<boolean | undefined>;
	beforeLeave(room: IRoom): Promise<void>;
	beforeUserRemoved(room: IRoom): Promise<void>;
	beforeNameChange(room: IRoom): Promise<void>;
	beforeTopicChange(room: IRoom): Promise<void>;
	saveRoomName(roomId: string, userId: string, name: string): Promise<void>;
	addUserRoleRoomScoped(fromUserId: string, userId: string, roomId: string, role: 'moderator' | 'owner' | 'leader' | 'user'): Promise<void>;
	/** Takes a room role from a member on behalf of `fromUserId`, as far as their permissions allow */
	removeUserRoleRoomScoped(fromUserId: string, userId: string, roomId: string, role: 'moderator' | 'owner'): Promise<void>;
	/** Makes a member a moderator of a room at the request of one of its moderators, whether or not `set-moderator` covers them */
	addModeratorForRoomModerator(fromUserId: string, roomId: string, userId: string): Promise<void>;
	/** Mutes or unmutes a member on behalf of `fromUserId`, as far as their permissions allow */
	setMemberVoice(fromUserId: string, roomId: string, username: string, voice: boolean): Promise<void>;
	/** Adds users to a room on behalf of `fromUserId`, as far as their permissions allow */
	addUsersToRoomAs(fromUserId: string, roomId: string, usernames: string[]): Promise<void>;
	/** Removes a member from a room on behalf of `fromUserId`, as far as their permissions allow */
	removeUserFromRoomAs(fromUserId: string, roomId: string, username: string): Promise<void>;
	/** Bans or unbans a user from a room on behalf of `fromUserId`, as far as their permissions allow */
	setUserBanned(fromUserId: string, roomId: string, username: string, banned: boolean): Promise<void>;
	/** Changes a room's settings on behalf of `fromUserId`, as far as their permissions allow */
	saveRoomSettingsAs(
		fromUserId: string,
		roomId: string,
		settings: Partial<{ roomName: string; roomDescription: string; roomType: 'c' | 'p'; readOnly: boolean; joinCode: string }>,
	): Promise<void>;
	/** Deletes a room on behalf of `fromUserId`, as far as their permissions allow */
	eraseRoomAs(fromUserId: string, roomId: string): Promise<void>;
	/** Deletes, as the system, a room nobody belongs to any more; tells whether it did */
	deleteEmptyRoom(roomId: string): Promise<boolean>;
	createUserSubscription(params: {
		room: IRoom;
		ts: Date;
		userToBeAdded: IUser;
		inviter?: Pick<IUser, '_id' | 'username'>;
		createAsHidden?: boolean;
		skipAlertSound?: boolean;
		skipSystemMessage?: boolean;
		status?: 'INVITED';
		roles?: ISubscription['roles'];
	}): Promise<string | undefined>;
	updateDirectMessageRoomName(
		room: IRoom,
		ignoreStatusFromSubs?: string[],
		updatedNames?: AtLeast<IUser, '_id' | 'name' | 'username'>[],
	): Promise<boolean>;
	markAsRead(room: IRoom, userId: string, readThreads?: boolean): Promise<void>;
	readThread(params: { user: IUser; room: IRoom; tmid: string }): Promise<void>;
	unbanAndInviteUser(
		subscription: ISubscription,
		inviteeUser: Pick<IUser, '_id' | 'username' | 'name'>,
		inviterUser: Required<Pick<IUser, '_id' | 'username'>> & Pick<IUser, 'name'>,
	): Promise<void>;
}
