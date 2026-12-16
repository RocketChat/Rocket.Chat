import type { IMessage, IRoom, IUser, RoomType } from '@rocket.chat/core-typings';
import { isEditedMessage } from '@rocket.chat/core-typings';
import type { Updater } from '@rocket.chat/models';
import { Messages, Subscriptions, Rooms } from '@rocket.chat/models';
import moment from 'moment';

import { callbacks } from '../../lib/callbacks';
import { messageContainsHighlight } from '../../lib/notifications/message/messageContainsHighlight';
import {
	notifyOnSubscriptionChanged,
	notifyOnSubscriptionChangedByRoomIdAndUserId,
	notifyOnSubscriptionChangedByRoomIdAndUserIds,
} from '../../lib/notifyListener';
import { settings } from '../../settings';

export async function getMentions(message: IMessage): Promise<{ toAll: boolean; toHere: boolean; mentionIds: string[] }> {
	const {
		mentions,
		u: { _id: senderId },
	} = message;

	if (!mentions) {
		return {
			toAll: false,
			toHere: false,
			mentionIds: [],
		};
	}

	const toAll = mentions.some(({ _id }) => _id === 'all');
	const toHere = mentions.some(({ _id }) => _id === 'here');

	const teamsMentions = mentions.filter((mention) => mention.type === 'team');
	const filteredMentions = mentions
		.filter((mention) => !mention.type || mention.type === 'user')
		.filter(({ _id }) => _id !== senderId && !['all', 'here'].includes(_id))
		.map(({ _id }) => _id);

	const mentionIds = await callbacks.run('beforeGetMentions', filteredMentions, teamsMentions);

	return {
		toAll,
		toHere,
		mentionIds,
	};
}

type UnreadCountType = 'all_messages' | 'user_mentions_only' | 'group_mentions_only' | 'user_and_group_mentions_only';

const getGroupMentions = (roomType: RoomType, unreadCount: Exclude<UnreadCountType, 'user_mentions_only'>): number => {
	const incUnreadByGroup = ['all_messages', 'group_mentions_only', 'user_and_group_mentions_only'].includes(unreadCount);
	return roomType === 'd' || roomType === 'l' || incUnreadByGroup ? 1 : 0;
};

const getUserMentions = (roomType: RoomType, unreadCount: Exclude<UnreadCountType, 'group_mentions_only'>): number => {
	const incUnreadByUser = ['all_messages', 'user_mentions_only', 'user_and_group_mentions_only'].includes(unreadCount);
	return roomType === 'd' || roomType === 'l' || incUnreadByUser ? 1 : 0;
};

export const getUserIdsFromHighlights = async (rid: IRoom['_id'], message: IMessage): Promise<string[]> => {
	const highlightOptions = { projection: { 'userHighlights': 1, 'u._id': 1 } };
	const subs = await Subscriptions.findByRoomWithUserHighlights(rid, highlightOptions).toArray();

	return subs
		.filter(
			({ userHighlights, u: { _id: uid } }) => userHighlights && messageContainsHighlight(message, userHighlights) && uid !== message.u._id,
		)
		.map(({ u: { _id: uid } }) => uid);
};

const getUnreadSettingCount = (roomType: RoomType): UnreadCountType => {
	let unreadSetting = 'Unread_Count';
	switch (roomType) {
		case 'd': {
			unreadSetting = 'Unread_Count_DM';
			break;
		}
		case 'l': {
			unreadSetting = 'Unread_Count_Omni';
			break;
		}
	}

	return settings.get(unreadSetting);
};

type ThreadParentMessage = Pick<IMessage, 'u' | 'tcount' | 'replies'>;

const getThreadUnreadUserIds = (
	{ u, tcount, replies = [] }: ThreadParentMessage,
	room: IRoom,
	userIds: IUser['_id'][],
	senderId: IUser['_id'],
) =>
	[
		...new Set([
			...replies,
			...(!tcount || !replies.length ? [u._id] : []),
			...(!tcount && room.t === 'd' ? (room.uids ?? []) : []),
			...userIds,
		]),
	].filter((userId) => userId !== senderId);

async function updateUsersSubscriptions(message: IMessage, room: IRoom, threadParentMessage?: ThreadParentMessage | null): Promise<void> {
	if (!room || (message.tmid && !message.tshow)) {
		return;
	}

	const [mentions, highlightIds] = await Promise.all([getMentions(message), getUserIdsFromHighlights(room._id, message)]);

	const { toAll, toHere, mentionIds } = mentions;
	const userIds = [...new Set([...mentionIds, ...highlightIds])];
	const unreadInThreadUserIds = threadParentMessage ? getThreadUnreadUserIds(threadParentMessage, room, userIds, message.u._id) : [];
	const roomMentionIds = threadParentMessage ? [] : userIds;
	const unreadCount = getUnreadSettingCount(room.t);
	const unreadAllMessages = unreadCount === 'all_messages';

	const userMentionInc = getUserMentions(room.t, unreadCount as Exclude<UnreadCountType, 'group_mentions_only'>);
	const groupMentionInc = getGroupMentions(room.t, unreadCount as Exclude<UnreadCountType, 'user_mentions_only'>);

	// find all subscriptions that will need to be notified after the update.
	// we need to use toArray() here and keep results in memory because we'll update the them later
	const subs = await Subscriptions.findByRoomIdAndNotAlertOrOpenExcludingUserIds({
		roomId: room._id,
		uidsExclude: [message.u._id],
		uidsInclude: roomMentionIds,
		onlyRead: !toAll && !toHere && !unreadAllMessages,
	}).toArray();

	if (roomMentionIds.length) {
		const mentionedUnreadInc = toAll || toHere ? Math.max(userMentionInc, groupMentionInc) : userMentionInc;
		await Subscriptions.incUserMentionsAndUnreadForRoomIdAndUserIds(room._id, roomMentionIds, 1, mentionedUnreadInc, message.u._id);
	}
	if (toAll || toHere) {
		await Subscriptions.incGroupMentionsAndUnreadForRoomIdExcludingUserIds(
			room._id,
			[message.u._id, ...roomMentionIds, ...unreadInThreadUserIds],
			message.u._id,
			1,
			groupMentionInc,
		);
	}

	if (!toAll && !toHere && unreadAllMessages) {
		await Subscriptions.incUnreadForRoomIdExcludingUserIds(
			room._id,
			[...userIds, message.u._id, ...unreadInThreadUserIds],
			1,
			message.u._id,
		);
	}

	// update subscriptions of other members of the room
	await Promise.all([
		Subscriptions.setAlertForRoomIdExcludingUserId(message.rid, message.u._id),
		Subscriptions.setOpenForRoomIdExcludingUserId(message.rid, message.u._id),
	]);

	subs.forEach((sub) => {
		if (sub.ignored?.includes(message.u._id)) {
			if (!sub.open) {
				void notifyOnSubscriptionChanged({ ...sub, open: true }, 'updated');
			}
			return;
		}

		const getsRoomCounters = !unreadInThreadUserIds.includes(sub.u._id);
		const hasUserMention = roomMentionIds.includes(sub.u._id);
		const shouldIncUnread = getsRoomCounters && (hasUserMention || toAll || toHere || unreadAllMessages);
		void notifyOnSubscriptionChanged(
			{
				...sub,
				alert: true,
				open: true,
				...(shouldIncUnread && { unread: sub.unread + 1 }),
				...(hasUserMention && { userMentions: sub.userMentions + 1 }),
				...(getsRoomCounters && !hasUserMention && (toAll || toHere) && { groupMentions: sub.groupMentions + 1 }),
			},
			'updated',
		);
	});

	// update subscription of the message sender
	const setAsReadResponse = await Subscriptions.setAsReadByRoomIdAndUserId(message.rid, message.u._id);
	if (setAsReadResponse.modifiedCount) {
		void notifyOnSubscriptionChangedByRoomIdAndUserId(message.rid, message.u._id);
	}
}

export async function updateThreadUsersSubscriptions(message: IMessage, replies: IUser['_id'][]): Promise<void> {
	// Don't increase unread counter on thread messages
	const repliesPlusSender = [...new Set([message.u._id, ...replies])];

	const responses = await Promise.all([
		Subscriptions.setAlertForRoomIdAndUserIds(message.rid, replies, message.u._id),
		Subscriptions.setOpenForRoomIdAndUserIds(message.rid, repliesPlusSender),
		Subscriptions.setLastReplyForRoomIdAndUserIds(message.rid, repliesPlusSender, new Date()),
	]);

	if (responses.some((response) => response?.modifiedCount)) {
		void notifyOnSubscriptionChangedByRoomIdAndUserIds(message.rid, repliesPlusSender);
	}
}

/**
 * Highlights the room for the members who don't follow the thread of a reply, without counting the reply as unread.
 */
export async function setRoomAlertForThreadNonFollowers(message: IMessage, followers: IUser['_id'][]): Promise<void> {
	const subs = await Subscriptions.findByRoomIdAndNotAlertOrOpenExcludingUserIds(
		{
			roomId: message.rid,
			uidsExclude: [message.u._id, ...followers],
			onlyRead: true,
		},
		{ projection: { 'u._id': 1, 'alert': 1, 'ignored': 1, 'status': 1 } },
	).toArray();

	const isActiveMember = (sub: (typeof subs)[number]) => !sub.status;
	const uidsToAlert = subs
		.filter((sub) => isActiveMember(sub) && !sub.alert && !sub.ignored?.includes(message.u._id))
		.map((sub) => sub.u._id);
	if (!uidsToAlert.length) {
		return;
	}

	const response = await Subscriptions.setAlertForRoomIdAndUserIds(message.rid, uidsToAlert, message.u._id);
	if (response.modifiedCount) {
		void notifyOnSubscriptionChangedByRoomIdAndUserIds(message.rid, uidsToAlert);
	}
}

export async function notifyUsersOnMessage(message: IMessage, room: IRoom, roomUpdater: Updater<IRoom>): Promise<IMessage> {
	// Skips this callback if the message was edited and increments it if the edit was way in the past (aka imported)
	if (isEditedMessage(message)) {
		if (Math.abs(moment(message.editedAt).diff(Date.now())) > 60000) {
			// TODO: Review as I am not sure how else to get around this as the incrementing of the msgs count shouldn't be in this callback
			Rooms.getIncMsgCountUpdateQuery(1, roomUpdater);
			return message;
		}

		// Only updates last message if it was edited (skip rest of callback)
		if (
			settings.get('Store_Last_Message') &&
			(!message.tmid || message.tshow) &&
			(!room.lastMessage || room.lastMessage._id === message._id)
		) {
			Rooms.getLastMessageUpdateQuery(message, roomUpdater);
		}

		return message;
	}

	if (message.ts && Math.abs(moment(message.ts).diff(Date.now())) > 60000) {
		Rooms.getIncMsgCountUpdateQuery(1, roomUpdater);
		return message;
	}

	// If message sent ONLY on a thread, skips the rest as it is done on a callback specific to threads
	if (message.tmid && !message.tshow) {
		Rooms.getIncMsgCountUpdateQuery(1, roomUpdater);
		return message;
	}

	// Update all the room activity tracker fields
	Rooms.setIncMsgCountAndSetLastMessageUpdateQuery(1, message, !!settings.get('Store_Last_Message'), roomUpdater);
	const threadParentMessage = message.tmid
		? await Messages.findOneById<ThreadParentMessage>(message.tmid, { projection: { u: 1, tcount: 1, replies: 1 } })
		: null;
	await updateUsersSubscriptions(message, room, threadParentMessage);

	return message;
}

export async function notifyUsersOnSystemMessage(message: IMessage, room: IRoom): Promise<IMessage> {
	const roomUpdater = Rooms.getUpdater();
	Rooms.setIncMsgCountAndSetLastMessageUpdateQuery(1, message, !!settings.get('Store_Last_Message'), roomUpdater);

	if (roomUpdater.hasChanges()) {
		await Rooms.updateFromUpdater({ _id: room._id }, roomUpdater);
	}

	// TODO: Rewrite to use just needed calls from the function
	await updateUsersSubscriptions(message, room);

	return message;
}

callbacks.add(
	'afterSaveMessage',
	async (message, { room, roomUpdater }) => {
		if (!roomUpdater) {
			return message;
		}

		await notifyUsersOnMessage(message, room, roomUpdater);

		return message;
	},
	callbacks.priority.MEDIUM,
	'notifyUsersOnMessage',
);
