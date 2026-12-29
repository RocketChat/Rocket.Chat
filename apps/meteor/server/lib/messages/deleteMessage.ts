import { AppEvents, Apps } from '@rocket.chat/apps';
import { api, Message, ClientSafeError } from '@rocket.chat/core-services';
import { isThreadMessage, type AtLeast, type IMessage, type IRoom, type IThreadMessage, type IUser } from '@rocket.chat/core-typings';
import { Messages, Rooms, Uploads, Users, ReadReceipts, ReadReceiptsArchive, Subscriptions } from '@rocket.chat/models';

import { settings } from '../../settings';
import { canDeleteMessageAsync } from '../authorization/canDeleteMessage';
import { callbacks } from '../callbacks';
import { SystemLogger } from '../logger/system';
import { FileUpload } from '../media/file-upload';
import { notifyOnRoomChangedById, notifyOnMessageChange, notifyOnSubscriptionChangedByRoomIdAndUserIds } from '../notifyListener';
import { getMessageRecipients } from './getMessageRecipients';

export const deleteMessageValidatingPermission = async (message: AtLeast<IMessage, '_id'>, userId: IUser['_id']): Promise<void> => {
	if (!message?._id) {
		throw new ClientSafeError('error-invalid-message', 'Invalid message');
	}
	if (!userId) {
		throw new ClientSafeError('error-unauthenticated', 'Unauthenticated');
	}

	const user = await Users.findOneById(userId);
	const originalMessage = await Messages.findOneById(message._id);

	if (!originalMessage || !user || !(await canDeleteMessageAsync(user, originalMessage))) {
		throw new ClientSafeError('error-action-not-allowed', 'Not allowed');
	}

	return deleteMessage(originalMessage, user);
};

export async function deleteMessage(message: IMessage, user: IUser): Promise<void> {
	const deletedMsg: IMessage | null = await Messages.findOneById(message._id);
	const isThread = (deletedMsg?.tcount || 0) > 0;
	const keepHistory = settings.get('Message_KeepHistory') || isThread;
	const showDeletedStatus = settings.get('Message_ShowDeletedStatus') || isThread;

	const room = await Rooms.findOneById(message.rid, {
		projection: { t: 1, uids: 1, lastMessage: 1, prid: 1, mid: 1, federated: 1, federation: 1 },
	});

	if (deletedMsg) {
		const prevent = await Apps.self?.triggerEvent(AppEvents.IPreMessageDeletePrevent, deletedMsg);
		if (prevent) {
			throw new ClientSafeError('error-app-prevented-deleting', 'A Rocket.Chat App prevented the message deleting.');
		}

		if (room) {
			await Message.beforeDelete(deletedMsg, room);
		}
	}

	if (deletedMsg && isThreadMessage(deletedMsg)) {
		await deleteThreadMessage(deletedMsg, user, room);
	}

	const files = (message.files || [message.file]).filter(Boolean); // Keep compatibility with old messages

	let removed = false;
	if (keepHistory) {
		if (showDeletedStatus) {
			// TODO is there a better way to tell TS "IUser[username]" is not undefined?
			await Messages.cloneAndSaveAsHistoryById(message._id, user as Required<Pick<IUser, '_id' | 'username' | 'name'>>);
		} else {
			removed = (await Messages.setHiddenById(message._id, true)).modifiedCount === 1;
		}

		for (const file of files) {
			if (file?._id) {
				await Uploads.updateOne({ _id: file._id }, { $set: { _hidden: true } });
			}
		}
	} else {
		if (!showDeletedStatus) {
			removed = (await Messages.removeById(message._id)).deletedCount === 1;
		}
		await ReadReceipts.removeByMessageId(message._id);
		await ReadReceiptsArchive.removeByMessageId(message._id);

		for (const file of files) {
			if (file?._id) {
				await FileUpload.getStore('Uploads').deleteById(file._id);
			}
		}
	}
	if (showDeletedStatus) {
		// TODO is there a better way to tell TS "IUser[username]" is not undefined?
		removed =
			(await Messages.setAsDeletedByIdAndUser(message._id, user as Required<Pick<IUser, '_id' | 'username' | 'name'>>)).modifiedCount === 1;
	} else {
		void api.broadcast('notify.deleteMessage', message.rid, { _id: message._id });
	}

	await updateUnreadAfterDeletion(removed, deletedMsg, room).catch((err) => {
		SystemLogger.error({ msg: 'Failed to update DM unread state after message deletion', err, rid: message.rid });
	});

	// update last message
	if (settings.get('Store_Last_Message') && (!room?.lastMessage || room.lastMessage._id === message._id)) {
		const lastMessageNotDeleted = await Messages.getLastVisibleUserMessageSentByRoomId(message.rid);
		await Rooms.resetLastMessageById(message.rid, lastMessageNotDeleted, -1);
	} else {
		// decrease message count
		await Rooms.decreaseMessageCountById(message.rid, 1);
	}

	await callbacks.run('afterDeleteMessage', deletedMsg, { room, user });

	void notifyOnRoomChangedById(message.rid);

	if (keepHistory || showDeletedStatus) {
		void notifyOnMessageChange({
			id: message._id,
		});
	}

	if (deletedMsg) {
		void Apps.self?.triggerEvent(AppEvents.IPostMessageDeleted, deletedMsg, user);
	}
}

async function deleteThreadMessage(message: IThreadMessage, user: IUser, room: IRoom | null): Promise<void> {
	const updatedParentMessage = await Messages.decreaseReplyCountById(message.tmid, -1);

	if (room) {
		const { modifiedCount } = await Subscriptions.removeUnreadThreadsByRoomId(room._id, [message.tmid]);
		if (modifiedCount > 0) {
			// The replies array contains the ids of all the users that are following the thread (everyone that is involved + the ones who are following)
			// Technically, user._id is already in the message.replies array, but since we don't have any strong
			// guarantees of it, we are adding again to make sure it is there.
			const userIdsThatAreWatchingTheThread = [...new Set([user._id, ...(message.replies || [])])];
			// So they can decrement the unread threads count
			void notifyOnSubscriptionChangedByRoomIdAndUserIds(room._id, userIdsThatAreWatchingTheThread);
		}
	}

	if (updatedParentMessage?.tcount === 0) {
		void notifyOnMessageChange({
			id: message.tmid,
		});
	}
}

async function decrementUnreadDirectMessage(message: IMessage, recipientId: string): Promise<void> {
	const { toAll, toHere, userIds } = await getMessageRecipients(message.rid, message);
	const recipientMentioned = userIds.includes(recipientId);
	const groupMentioned = !recipientMentioned && (toAll || toHere);
	// Check the read boundary in the same write, in case the recipient just opened the DM.
	const { modifiedCount } = await Subscriptions.updateManyWithoutTimestamp(
		{
			'rid': message.rid,
			't': 'd',
			'u._id': recipientId,
			'ignored': { $ne: message.u._id },
			'unread': { $gt: 0 },
			'$or': [{ ls: { $exists: false } }, { ls: { $lt: message.ts } }],
		},
		[
			{
				$set: {
					unread: { $subtract: ['$unread', 1] },
					...(recipientMentioned && { userMentions: { $max: [0, { $subtract: [{ $ifNull: ['$userMentions', 0] }, 1] }] } }),
					...(groupMentioned && { groupMentions: { $max: [0, { $subtract: [{ $ifNull: ['$groupMentions', 0] }, 1] }] } }),
					alert: { $cond: [{ $and: [{ $eq: ['$unread', 1] }, { $eq: [{ $size: { $ifNull: ['$tunread', []] } }, 0] }] }, false, '$alert'] },
					_updatedAt: '$$NOW',
				},
			},
		],
	);

	if (modifiedCount) {
		await notifyOnSubscriptionChangedByRoomIdAndUserIds(message.rid, [recipientId]);
	}
}

async function updateUnreadAfterDeletion(removed: boolean, message: IMessage | null, room: IRoom | null): Promise<void> {
	if (!removed || !message || (message.t && message.t !== 'e2e') || message.tmid || (message.tcount ?? 0) > 0) {
		return;
	}
	if (
		room?.t !== 'd' ||
		room.uids?.length !== 2 ||
		!room.uids.includes(message.u._id) ||
		settings.get('Unread_Count_DM') !== 'all_messages'
	) {
		return;
	}
	const recipientId = room.uids.find((id) => id !== message.u._id);
	if (recipientId) {
		await decrementUnreadDirectMessage(message, recipientId);
	}
}
