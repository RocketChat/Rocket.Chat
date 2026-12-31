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
	const shouldDecrementMessageCount = Boolean(deletedMsg && !deletedMsg._hidden);
	const isThread = (deletedMsg?.tcount || 0) > 0;
	const keepHistory = settings.get('Message_KeepHistory') || isThread;
	const showDeletedStatus = settings.get('Message_ShowDeletedStatus') || isThread;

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

	if (deletedMsg && isThreadMessage(deletedMsg)) {
		await deleteThreadMessage(deletedMsg, user, room);
	}

	const fileIds = deletedMsg
		? new Set([deletedMsg.file, ...(deletedMsg.files ?? [])].flatMap((file) => file?._id ?? []))
		: new Set<string>();

	let failedUploadIds: string[] = [];

	if (keepHistory) {
		if (showDeletedStatus) {
			// TODO is there a better way to tell TS "IUser[username]" is not undefined?
			await Messages.cloneAndSaveAsHistoryById(message._id, user as Required<Pick<IUser, '_id' | 'username' | 'name'>>);
		} else {
			await Messages.setHiddenById(message._id, true);
		}

		failedUploadIds = await processMessageUploads(fileIds, message._id, 'hide');
	} else {
		if (!showDeletedStatus) {
			await Messages.removeById(message._id);
		}
		await ReadReceipts.removeByMessageId(message._id);
		await ReadReceiptsArchive.removeByMessageId(message._id);

		failedUploadIds = await processMessageUploads(fileIds, message._id, 'delete');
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
		await Rooms.resetLastMessageById(message.rid, lastMessageNotDeleted, shouldDecrementMessageCount ? -1 : 0);
	} else if (shouldDecrementMessageCount) {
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

	if (failedUploadIds.length > 0) {
		throw new Error(`Failed to process uploads during message deletion: ${failedUploadIds.join(', ')}`);
	}
}

async function processMessageUploads(fileIds: Set<string>, messageId: IMessage['_id'], action: 'hide' | 'delete'): Promise<string[]> {
	if (fileIds.size === 0) {
		return [];
	}

	const failedFileIds: string[] = [];
	const store = action === 'delete' ? FileUpload.getStore('Uploads') : undefined;

	for (const fileId of fileIds) {
		try {
			if (action === 'delete') {
				if (!store) {
					throw new Error('Uploads store is not registered');
				}
				await store.deleteById(fileId);
			} else {
				await Uploads.updateOne({ _id: fileId }, { $set: { _hidden: true } });
			}
		} catch (err) {
			SystemLogger.error({ msg: `Failed to ${action} upload while deleting message`, fileId, messageId, err });
			failedFileIds.push(fileId);
		}
	}

	return failedFileIds;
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
