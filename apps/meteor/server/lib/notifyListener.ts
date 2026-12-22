import { api } from '@rocket.chat/core-services';
import type {
	IRocketChatRecord,
	IRoom,
	ILoginServiceConfiguration,
	ISetting,
	IRole,
	IPermission,
	IIntegration,
	LoginServiceConfiguration as LoginServiceConfigurationData,
	ILivechatInquiryRecord,
	ILivechatPriority,
	ILivechatDepartmentAgents,
	IEmailInbox,
	IIntegrationHistory,
	AtLeast,
	ISubscription,
	ISettingColor,
	IUser,
	IMessage,
	SettingValue,
	MessageTypesValues,
	ILivechatContact,
} from '@rocket.chat/core-typings';
import {
	Rooms,
	LivechatRooms,
	Permissions,
	Settings,
	Roles,
	Integrations,
	LoginServiceConfiguration,
	IntegrationHistory,
	Subscriptions,
	LivechatInquiry,
	LivechatDepartmentAgents,
	Users,
	Messages,
} from '@rocket.chat/models';
import mem from 'mem';

import { subscriptionFields } from '../../lib/publishFields';
import { keepPublicAuthorFields } from './messages/keepPublicAuthorFields';
import { listMessageCopiesForReaders, listUsersNotClearedFor } from './messages/securityLabels';
import { shouldHideSystemMessage } from './systemMessage/hideSystemMessage';

type ClientAction = 'inserted' | 'updated' | 'removed';

export const notifyOnLivechatPriorityChanged = async (
	data: Pick<ILivechatPriority, 'name' | '_id'>,
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const { _id, ...rest } = data;
	void api.broadcast('watch.priorities', { clientAction, id: _id, diff: { ...rest } });
};

export const notifyOnRoomChanged = async <T extends IRocketChatRecord>(
	data: T | T[],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const items = Array.isArray(data) ? data : [data];
	for (const item of items) {
		void api.broadcast('watch.rooms', { clientAction, room: item });
	}
};

export const notifyOnRoomChangedById = async <T extends IRocketChatRecord>(
	ids: T['_id'] | T['_id'][],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const eligibleIds = Array.isArray(ids) ? ids : [ids];
	const items = Rooms.findByIds(eligibleIds);
	for await (const item of items) {
		void api.broadcast('watch.rooms', { clientAction, room: item });
	}
};

export const notifyOnRoomChangedByUsernamesOrUids = async <T extends IRoom>(
	uids: T['u']['_id'][],
	usernames: T['u']['username'][],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const items = Rooms.findByUsernamesOrUids(uids, usernames);
	for await (const item of items) {
		void api.broadcast('watch.rooms', { clientAction, room: item });
	}
};

export const notifyOnRoomChangedByContactId = async <T extends ILivechatContact>(
	contactId: T['_id'],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const cursor = LivechatRooms.findOpenByContactId(contactId);

	void cursor.forEach((room) => {
		void api.broadcast('watch.rooms', { clientAction, room });
	});
};

export const notifyOnRoomChangedByUserDM = async <T extends IRoom>(
	userId: T['u']['_id'],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const items = Rooms.findDMsByUids([userId]);
	for await (const item of items) {
		void api.broadcast('watch.rooms', { clientAction, room: item });
	}
};

export const notifyOnPermissionChanged = async (permission: IPermission, clientAction: ClientAction = 'updated'): Promise<void> => {
	void api.broadcast('permission.changed', { clientAction, data: permission });

	if (permission.level === 'settings' && permission.settingId) {
		const setting = await Settings.findOneNotHiddenById(permission.settingId);
		if (!setting) {
			return;
		}
		void notifyOnSettingChanged(setting, 'updated');
	}
};

export const notifyOnPermissionChangedById = async (pid: IPermission['_id'], clientAction: ClientAction = 'updated'): Promise<void> => {
	const permission = await Permissions.findOneById(pid);
	if (!permission) {
		return;
	}

	return notifyOnPermissionChanged(permission, clientAction);
};

export const notifyOnRoleChanged = async <T extends IRole>(role: T, clientAction: 'removed' | 'changed' = 'changed'): Promise<void> => {
	void api.broadcast('watch.roles', { clientAction, role });
};

export const notifyOnRoleChangedById = async <T extends IRole>(
	id: T['_id'],
	clientAction: 'removed' | 'changed' = 'changed',
): Promise<void> => {
	const role = await Roles.findOneById(id);
	if (!role) {
		return;
	}

	void notifyOnRoleChanged(role, clientAction);
};

export const notifyOnLoginServiceConfigurationChanged = async <T extends ILoginServiceConfiguration>(
	service: Partial<T> & Pick<T, '_id'>,
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	void api.broadcast('watch.loginServiceConfiguration', {
		clientAction,
		id: service._id,
		data: service,
	});
};

export const notifyOnLoginServiceConfigurationChangedByService = async <T extends ILoginServiceConfiguration>(
	service: T['service'],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const item = await LoginServiceConfiguration.findOneByService<Omit<LoginServiceConfigurationData, 'secret'>>(service, {
		projection: { secret: 0 },
	});
	if (!item) {
		return;
	}

	void notifyOnLoginServiceConfigurationChanged(item, clientAction);
};

export const notifyOnIntegrationChanged = async <T extends IIntegration>(
	data: T,
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	void api.broadcast('watch.integrations', { clientAction, id: data._id, data });
};

export const notifyOnIntegrationChangedById = async <T extends IIntegration>(
	id: T['_id'],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const item = await Integrations.findOneById(id);
	if (!item) {
		return;
	}

	void api.broadcast('watch.integrations', { clientAction, id: item._id, data: item });
};

export const notifyOnIntegrationChangedByUserId = async <T extends IIntegration>(
	id: T['userId'],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const items = Integrations.findByUserId(id);

	for await (const item of items) {
		void api.broadcast('watch.integrations', { clientAction, id: item._id, data: item });
	}
};

export const notifyOnIntegrationChangedByChannels = async <T extends IIntegration>(
	channels: T['channel'],
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	const items = Integrations.findByChannels(channels);

	for await (const item of items) {
		void api.broadcast('watch.integrations', { clientAction, id: item._id, data: item });
	}
};

export const notifyOnEmailInboxChanged = async <T extends IEmailInbox>(
	data: Pick<T, '_id'> | T, // TODO: improve typing
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	void api.broadcast('watch.emailInbox', { clientAction, id: data._id, data });
};

export const notifyOnLivechatInquiryChanged = async (
	data: ILivechatInquiryRecord | ILivechatInquiryRecord[],
	clientAction: ClientAction = 'updated',
	diff?: Partial<Record<keyof ILivechatInquiryRecord, unknown> & { queuedAt: unknown; takenAt: unknown }>,
): Promise<void> => {
	const items = Array.isArray(data) ? data : [data];

	for (const item of items) {
		void api.broadcast('watch.inquiries', { clientAction, inquiry: item, diff });
	}
};

export const notifyOnLivechatInquiryChangedById = async (
	ids: ILivechatInquiryRecord['_id'] | ILivechatInquiryRecord['_id'][],
	clientAction: ClientAction = 'updated',
	diff?: Partial<Record<keyof ILivechatInquiryRecord, unknown> & { queuedAt: unknown; takenAt: unknown }>,
): Promise<void> => {
	const eligibleIds = Array.isArray(ids) ? ids : [ids];

	const items =
		clientAction === 'removed'
			? LivechatInquiry.trashFind({ _id: { $in: eligibleIds } })
			: LivechatInquiry.find({ _id: { $in: eligibleIds } });

	if (!items) {
		return;
	}

	for await (const inquiry of items) {
		void api.broadcast('watch.inquiries', { clientAction, inquiry, diff });
	}
};

export const notifyOnLivechatInquiryChangedByVisitorIds = async (
	visitorIds: ILivechatInquiryRecord['v']['_id'][],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
	diff?: Partial<Record<keyof ILivechatInquiryRecord, unknown> & { queuedAt: Date; takenAt: Date }>,
): Promise<void> => {
	const cursor = LivechatInquiry.findByVisitorIds(visitorIds);

	void cursor.forEach((inquiry) => {
		void api.broadcast('watch.inquiries', { clientAction, inquiry, diff });
	});
};

export const notifyOnLivechatInquiryChangedByRoom = async (
	rids: ILivechatInquiryRecord['rid'] | ILivechatInquiryRecord['rid'][],
	clientAction: ClientAction = 'updated',
	diff?: Partial<Record<keyof ILivechatInquiryRecord, unknown> & { queuedAt: unknown; takenAt: unknown }>,
): Promise<void> => {
	const eligibleIds = Array.isArray(rids) ? rids : [rids];

	const items =
		clientAction === 'removed'
			? LivechatInquiry.trashFind({ rid: { $in: eligibleIds } })
			: LivechatInquiry.find({ rid: { $in: eligibleIds } });

	if (!items) {
		return;
	}

	for await (const inquiry of items) {
		void api.broadcast('watch.inquiries', { clientAction, inquiry, diff });
	}
};

export const notifyOnLivechatInquiryChangedByToken = async (
	token: ILivechatInquiryRecord['v']['token'],
	clientAction: ClientAction = 'updated',
	diff?: Partial<Record<keyof ILivechatInquiryRecord, unknown> & { queuedAt: unknown; takenAt: unknown }>,
): Promise<void> => {
	const inquiry = await LivechatInquiry.findOneByToken(token);

	if (!inquiry) {
		return;
	}

	void api.broadcast('watch.inquiries', { clientAction, inquiry, diff });
};

export const notifyOnIntegrationHistoryChanged = async <T extends IIntegrationHistory>(
	data: AtLeast<T, '_id'>,
	clientAction: ClientAction = 'updated',
	diff: Partial<T> = {},
): Promise<void> => {
	void api.broadcast('watch.integrationHistory', { clientAction, id: data._id, data, diff });
};

export const notifyOnIntegrationHistoryChangedById = async <T extends IIntegrationHistory>(
	id: T['_id'],
	clientAction: ClientAction = 'updated',
	diff: Partial<T> = {},
): Promise<void> => {
	const item = await IntegrationHistory.findOneById(id);

	if (!item) {
		return;
	}

	void api.broadcast('watch.integrationHistory', { clientAction, id: item._id, data: item, diff });
};

export const notifyOnLivechatDepartmentAgentChanged = async <T extends ILivechatDepartmentAgents>(
	data: Partial<T> & Pick<T, '_id' | 'agentId' | 'departmentId'>,
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	void api.broadcast('watch.livechatDepartmentAgents', { clientAction, id: data._id, data });
};

export const notifyOnLivechatDepartmentAgentChangedByDepartmentId = async <T extends ILivechatDepartmentAgents>(
	departmentId: T['departmentId'],
	clientAction: 'inserted' | 'updated' = 'updated',
): Promise<void> => {
	const items = LivechatDepartmentAgents.findByDepartmentId(departmentId, { projection: { _id: 1, agentId: 1, departmentId: 1 } });

	for await (const item of items) {
		void api.broadcast('watch.livechatDepartmentAgents', { clientAction, id: item._id, data: item });
	}
};

export const notifyOnLivechatDepartmentAgentChangedByAgentsAndDepartmentId = async <T extends ILivechatDepartmentAgents>(
	agentsIds: T['agentId'][],
	departmentId: T['departmentId'],
	clientAction: 'inserted' | 'updated' = 'updated',
): Promise<void> => {
	const items = LivechatDepartmentAgents.findByAgentsAndDepartmentId(agentsIds, departmentId, {
		projection: { _id: 1, agentId: 1, departmentId: 1 },
	});

	for await (const item of items) {
		void api.broadcast('watch.livechatDepartmentAgents', { clientAction, id: item._id, data: item });
	}
};

export const notifyOnSettingChanged = async (
	setting: ISetting & { editor?: ISettingColor['editor'] },
	clientAction: ClientAction = 'updated',
): Promise<void> => {
	void api.broadcast('watch.settings', { clientAction, setting });
};

export const notifyOnSettingChangedById = async (id: ISetting['_id'], clientAction: ClientAction = 'updated'): Promise<void> => {
	const item = clientAction === 'removed' ? await Settings.trashFindOneById(id) : await Settings.findOneById(id);

	if (!item) {
		return;
	}

	void api.broadcast('watch.settings', { clientAction, setting: item });
};

type NotifyUserChange = {
	id: IUser['_id'];
	clientAction: 'inserted' | 'removed' | 'updated';
	data?: IUser;
	diff?: Record<string, any>;
	unset?: Record<string, number>;
};

export const notifyOnUserChange = async ({ clientAction, id, data, diff, unset }: NotifyUserChange) => {
	if (clientAction === 'removed') {
		void api.broadcast('watch.users', { clientAction, id });
		return;
	}

	if (clientAction === 'inserted') {
		if (!data) {
			return;
		}
		void api.broadcast('watch.users', { clientAction, id, data });
		return;
	}

	if (!diff) {
		return;
	}
	void api.broadcast('watch.users', { clientAction, diff, unset: unset || {}, id });
};

/**
 * Calls the callback only if DB Watchers are disabled
 */
export const notifyOnUserChangeAsync = async (cb: () => Promise<NotifyUserChange | NotifyUserChange[] | void>) => {
	const result = await cb();
	if (!result) {
		return;
	}

	if (Array.isArray(result)) {
		result.forEach((n) => notifyOnUserChange(n));
		return;
	}

	return notifyOnUserChange(result);
};

// TODO this may be only useful on 'inserted'
export const notifyOnUserChangeById = async ({
	clientAction,
	id,
}: {
	id: IUser['_id'];
	clientAction: 'inserted' | 'removed' | 'updated';
}) => {
	const user = await Users.findOneById(id);
	if (!user) {
		return;
	}

	void notifyOnUserChange({ id, clientAction, data: user });
};

const getUserNameCached = mem(
	async (userId: string): Promise<string | undefined> => {
		const user = await Users.findOne<Pick<IUser, 'name'>>(userId, { projection: { name: 1 } });
		return user?.name;
	},
	{ maxAge: 10000 },
);

const getSettingCached = mem(async (setting: string): Promise<SettingValue> => Settings.getValueById(setting), { maxAge: 10000 });

const getUsersByUsernamesCached = mem(
	async (usernames: string[]): Promise<Map<string, string | undefined>> => {
		const users = await Users.findByUsernames(usernames, { projection: { username: 1, name: 1 } }).toArray();
		return new Map(users.filter((u): u is IUser & { username: string } => !!u.username).map((u) => [u.username, u.name]));
	},
	{ maxAge: 10000, cacheKey: ([usernames]) => JSON.stringify([...usernames].sort()) },
);

export async function getMessageToBroadcast({ id, data }: { id: IMessage['_id']; data?: IMessage }): Promise<IMessage | void> {
	const message = data ?? (await Messages.findOneById(id));
	if (!message) {
		return;
	}

	if (message.t) {
		const hiddenSystemMessages = (await getSettingCached('Hide_System_Messages')) as MessageTypesValues[];
		const shouldHide = shouldHideSystemMessage(message.t, hiddenSystemMessages);

		if (shouldHide) {
			return;
		}
	}

	if (message._hidden || message.imported != null) {
		return;
	}

	keepPublicAuthorFields(message);

	const useRealName = (await getSettingCached('UI_Use_Real_Name')) === true;
	if (useRealName) {
		if (message.u?._id) {
			const name = await getUserNameCached(message.u._id);
			if (name) {
				message.u.name = name;
			}
		}

		if (message.mentions?.length) {
			for (const mention of message.mentions) {
				const name = await getUserNameCached(mention._id);
				if (name) {
					mention.name = name;
				}
			}
		}

		if (message.reactions) {
			const allUsernames = [...new Set(Object.values(message.reactions).flatMap((r) => r.usernames))];
			if (allUsernames.length > 0) {
				const nameByUsername = await getUsersByUsernamesCached(allUsernames);
				for (const reaction of Object.values(message.reactions)) {
					reaction.names = reaction.usernames.map((username) => nameByUsername.get(username) || username);
				}
			}
		}
	}

	return message;
}

const clearedAmong = async (message: Pick<IMessage, 'securityLabel'>, userIds: IUser['_id'][]): Promise<IUser['_id'][]> => {
	const notCleared = new Set(await listUsersNotClearedFor(message, userIds));
	return userIds.filter((uid) => !notCleared.has(uid));
};

/**
 * `onlyReadersOf` limits the broadcast to members cleared for another message, when the change is caused by it.
 */
export const notifyOnMessageChange = async ({
	id,
	data,
	onlyReadersOf,
}: {
	id: IMessage['_id'];
	data?: IMessage;
	onlyReadersOf?: Pick<IMessage, 'securityLabel'>;
}): Promise<void> => {
	const message = await getMessageToBroadcast({ id, data });
	if (!message) {
		return;
	}

	// Members are only looked up when the message or its thread is labeled; most broadcasts never need them
	let members: Promise<IUser['_id'][]> | undefined;
	const roomMembers = () => {
		members ??= Subscriptions.findByRoomId(message.rid, { projection: { 'u._id': 1 } })
			.toArray()
			.then((subscriptions) => subscriptions.map(({ u }) => u._id));
		return members;
	};

	let readers: IUser['_id'][] | undefined;
	if (message.securityLabel) {
		readers = await clearedAmong(message, await roomMembers());
	}
	if (onlyReadersOf?.securityLabel) {
		readers = await clearedAmong(onlyReadersOf, readers ?? (await roomMembers()));
	}

	const allowed = readers && new Set(readers);
	const variants = (await listMessageCopiesForReaders(message, async () => readers ?? roomMembers()))
		.map((variant) => ({ ...variant, readers: allowed ? variant.readers.filter((uid) => allowed.has(uid)) : variant.readers }))
		.filter((variant) => variant.readers.length);

	void api.broadcast('watch.messages', { message, ...(readers && { readers }), ...(variants.length && { variants }) });
};

export const notifyOnSubscriptionChanged = async (subscription: ISubscription, clientAction: ClientAction = 'updated'): Promise<void> => {
	void api.broadcast('watch.subscriptions', { clientAction, subscription });
};

export const notifyOnSubscriptionChangedByRoomIdAndUserId = async (
	rid: ISubscription['rid'],
	uid: ISubscription['u']['_id'],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByUserIdAndRoomIds(uid, [rid], { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionsChangedByRoomIdsAndUserId = async (
	roomIds: ISubscription['rid'][],
	uid: ISubscription['u']['_id'],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByUserIdAndRoomIds(uid, roomIds, { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionChangedById = async (
	id: ISubscription['_id'],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const subscription = await Subscriptions.findOneById(id);
	if (!subscription) {
		return;
	}

	void api.broadcast('watch.subscriptions', { clientAction, subscription });
};

export const notifyOnSubscriptionChangedByUserPreferences = async (
	uid: ISubscription['u']['_id'],
	notificationOriginField: keyof ISubscription,
	originFieldNotEqualValue: 'user' | 'subscription',
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByUserPreferences(uid, notificationOriginField, originFieldNotEqualValue, {
		projection: subscriptionFields,
	});

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionChangedByRoomId = async (
	rid: ISubscription['rid'],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByRoomId(rid, { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionChangedByAutoTranslateAndUserId = async (
	uid: ISubscription['u']['_id'],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByAutoTranslateAndUserId(uid, true, { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionChangedByUserIdAndRoomType = async (
	uid: ISubscription['u']['_id'],
	t: ISubscription['t'],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByUserIdAndRoomType(uid, t, { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionChangedByVisitorIds = async (
	visitorIds: Exclude<ISubscription['v'], undefined>['_id'][],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findOpenByVisitorIds(visitorIds, { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionChangedByNameAndRoomType = async (
	filter: Partial<Pick<ISubscription, 'name' | 't'>>,
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByNameAndRoomType(filter, { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionChangedByUserId = async (
	uid: ISubscription['u']['_id'],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByUserId(uid, { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};

export const notifyOnSubscriptionChangedByRoomIdAndUserIds = async (
	rid: ISubscription['rid'],
	uids: ISubscription['u']['_id'][],
	clientAction: Exclude<ClientAction, 'removed'> = 'updated',
): Promise<void> => {
	const cursor = Subscriptions.findByRoomIdAndUserIds(rid, uids, { projection: subscriptionFields });

	void cursor.forEach((subscription) => {
		void api.broadcast('watch.subscriptions', { clientAction, subscription });
	});
};
