import { AppEvents, Apps } from '@rocket.chat/apps';
import { api, Message, ClientSafeError } from '@rocket.chat/core-services';
import {
	isE2EEMessage,
	isThreadMessage,
	type AtLeast,
	type IMessage,
	type IRoom,
	type IThreadMessage,
	type IUser,
} from '@rocket.chat/core-typings';
import { Messages, Rooms, Uploads, Users, ReadReceipts, ReadReceiptsArchive, Subscriptions } from '@rocket.chat/models';

import { settings } from '../../settings';
import { canDeleteMessageAsync } from '../authorization/canDeleteMessage';
import { callbacks } from '../callbacks';
import { FileUpload } from '../media/file-upload';
import { notifyOnRoomChangedById, notifyOnMessageChange, notifyOnSubscriptionChangedByRoomIdAndUserIds } from '../notifyListener';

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

type DeleteMessageOptions = {
	/** The rest of the media group is being deleted too, so the message goes without a "message removed" notice of its own. */
	asPartOfMediaGroup?: boolean;
};

export async function deleteMessage(message: IMessage, user: IUser, { asPartOfMediaGroup }: DeleteMessageOptions = {}): Promise<void> {
	const deletedMsg: IMessage | null = await Messages.findOneById(message._id);
	const isThread = (deletedMsg?.tcount || 0) > 0;
	const keepHistory = settings.get('Message_KeepHistory') || isThread;
	const showDeletedStatus = (!asPartOfMediaGroup && settings.get('Message_ShowDeletedStatus')) || isThread;

	const room = await Rooms.findOneById(message.rid, { projection: { lastMessage: 1, prid: 1, mid: 1, federated: 1, federation: 1 } });

	if (deletedMsg) {
		const prevent = await Apps.self?.triggerEvent(AppEvents.IPreMessageDeletePrevent, deletedMsg);
		if (prevent) {
			throw new ClientSafeError('error-app-prevented-deleting', 'A Rocket.Chat App prevented the message deleting.');
		}

		if (room) {
			await Message.beforeDelete(deletedMsg, room);
		}
	}

	// The files go first: if an app keeps one of them, the main message is still there to show it.
	if (deletedMsg?.mediaGroupType && !asPartOfMediaGroup) {
		for await (const file of Messages.findVisibleFilesByMediaGroupIds([deletedMsg._id])) {
			await deleteMessage(file, user, { asPartOfMediaGroup: true });
		}
	}

	if (deletedMsg && isThreadMessage(deletedMsg)) {
		await deleteThreadMessage(deletedMsg, user, room);
	}

	const files = (message.files || [message.file]).filter(Boolean); // Keep compatibility with old messages

	if (keepHistory) {
		if (showDeletedStatus) {
			// TODO is there a better way to tell TS "IUser[username]" is not undefined?
			await Messages.cloneAndSaveAsHistoryById(message._id, user as Required<Pick<IUser, '_id' | 'username' | 'name'>>);
		} else {
			await Messages.setHiddenById(message._id, true);
		}

		for (const file of files) {
			if (file?._id) {
				await Uploads.updateOne({ _id: file._id }, { $set: { _hidden: true } });
			}
		}
	} else {
		if (!showDeletedStatus) {
			await Messages.removeById(message._id);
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
		await Messages.setAsDeletedByIdAndUser(message._id, user as Required<Pick<IUser, '_id' | 'username' | 'name'>>);
	} else {
		void api.broadcast('notify.deleteMessage', message.rid, { _id: message._id });
	}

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

	if (deletedMsg?.mediaGroupId && !asPartOfMediaGroup) {
		await deleteEmptyMediaGroup(deletedMsg.mediaGroupId, user);
	}
}

/** Removes the main message of a media group that has nothing left to show. */
async function deleteEmptyMediaGroup(mediaGroupId: IMessage['_id'], user: IUser): Promise<void> {
	const mainMessage = await Messages.findOneById(mediaGroupId);

	// An encrypted caption can't be told from an empty one here, so it is kept.
	if (!mainMessage?.mediaGroupType || mainMessage.msg || mainMessage.tcount || isE2EEMessage(mainMessage)) {
		return;
	}

	const [remainingFile] = await Messages.findVisibleFilesByMediaGroupIds([mediaGroupId], { projection: { _id: 1 }, limit: 1 }).toArray();
	if (!remainingFile) {
		await deleteMessage(mainMessage, user, { asPartOfMediaGroup: true });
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
