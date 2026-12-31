import type { IMessage, IRoom, ISubscription, IUser } from '@rocket.chat/core-typings';
import { isEditedMessage } from '@rocket.chat/core-typings';
import { Messages, Subscriptions, NotificationQueue } from '@rocket.chat/models';

import { getMentions, getUserIdsFromHighlights } from '../../../hooks/messages/notifyUsersOnMessage';
import { callbacks } from '../../callbacks';
import { notifyOnSubscriptionChangedByRoomIdAndUserIds, notifyOnSubscriptionChangedByRoomIdAndUserId } from '../../notifyListener';

export async function reply({ tmid }: { tmid?: string }, message: IMessage, parentMessage: IMessage, followers: string[]) {
	if (!tmid || isEditedMessage(message)) {
		return false;
	}

	const { rid, ts, u } = message;

	const { toAll, toHere, mentionIds } = await getMentions(message);

	const addToReplies = [
		...new Set([
			...followers,
			...mentionIds,
			...(Array.isArray(parentMessage.replies) && parentMessage.replies.length ? [u._id] : [parentMessage.u._id, u._id]),
		]),
	];

	await Messages.updateRepliesByThreadId(tmid, addToReplies, ts);

	const [highlightsUids, threadFollowers] = await Promise.all([
		getUserIdsFromHighlights(rid, message),
		Messages.getThreadFollowsByThreadId(tmid),
	]);

	const threadFollowersUids = threadFollowers?.filter((userId) => userId !== u._id && !mentionIds.includes(userId)) || [];

	// Notify everyone involved in the thread
	const notifyOptions = toAll || toHere ? { groupMention: true } : {};

	// Notify message mentioned users and highlights
	const mentionedUsers = [...new Set([...mentionIds, ...highlightsUids])];

	const promises = [Subscriptions.addUnreadThreadByRoomIdAndUserIds(rid, threadFollowersUids, tmid, u._id, notifyOptions)];

	if (mentionedUsers.length) {
		promises.push(Subscriptions.addUnreadThreadByRoomIdAndUserIds(rid, mentionedUsers, tmid, u._id, { userMention: true }));
	}

	if (highlightsUids.length) {
		promises.push(
			Subscriptions.setAlertForRoomIdAndUserIds(rid, highlightsUids, u._id),
			Subscriptions.setOpenForRoomIdAndUserIds(rid, highlightsUids),
		);
	}

	await Promise.allSettled(promises);

	void notifyOnSubscriptionChangedByRoomIdAndUserIds(rid, [...threadFollowersUids, ...mentionedUsers, ...highlightsUids]);
}

export async function follow({ tmid, uid }: { tmid: string; uid: string }) {
	if (!tmid || !uid) {
		return false;
	}

	await Messages.addThreadFollowerByThreadId(tmid, uid);
}

export async function unfollow({ tmid, rid, uid }: { tmid: string; rid: string; uid: string }) {
	if (!tmid || !uid) {
		return false;
	}

	const removeUnreadThreadResponse = await Subscriptions.removeUnreadThreadByRoomIdAndUserId(rid, uid, tmid);
	if (removeUnreadThreadResponse.modifiedCount) {
		void notifyOnSubscriptionChangedByRoomIdAndUserId(rid, uid);
	}

	await Messages.removeThreadFollowerByThreadId(tmid, uid);
}

const hasUnreadRoomMessage = async (
	{ rid, ls, ts, ignored = [] }: Pick<ISubscription, 'rid' | 'ls' | 'ts' | 'ignored'>,
	uid: IUser['_id'],
	tmid: IMessage['_id'],
): Promise<boolean> =>
	!!(await Messages.findOneVisibleByRoomIdAfterTimestampOutsideThread(rid, ls || ts, tmid, [uid, ...ignored], { projection: { _id: 1 } }));

export const readThread = async ({ user, room, tmid }: { user: IUser; room: IRoom; tmid: string }) => {
	const sub = await Subscriptions.findOneByRoomIdAndUserId(room._id, user._id, {
		projection: { rid: 1, tunread: 1, ls: 1, ts: 1, ignored: 1 },
	});
	if (!sub) {
		return;
	}

	const isLastUnreadThread = !!sub.tunread && sub.tunread.length <= 1 && sub.tunread.includes(tmid);
	// the alert flag is shared by threads and room messages, so it stays while either is unread
	const clearAlert = isLastUnreadThread && !(await hasUnreadRoomMessage(sub, user._id, tmid));

	const removeUnreadThreadResponse = await Subscriptions.removeUnreadThreadByRoomIdAndUserId(room._id, user._id, tmid, clearAlert);
	if (removeUnreadThreadResponse.modifiedCount) {
		void notifyOnSubscriptionChangedByRoomIdAndUserId(room._id, user._id);
	}

	await NotificationQueue.clearQueueByUserId(user._id);

	callbacks.runAsync('afterReadMessages', room, { uid: user._id, tmid });
};
