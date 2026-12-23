import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { isEditedMessage } from '@rocket.chat/core-typings';
import { Messages } from '@rocket.chat/models';

import { callbacks } from '../../lib/callbacks';
import type { SendMessageOptions } from '../../lib/messages/sendMessage';
import { reply } from '../../lib/messaging/threads/functions';
import { notifyOnMessageChange } from '../../lib/notifyListener';
import { settings } from '../../settings';
import { updateThreadUsersSubscriptions, getMentions } from './notifyUsersOnMessage';
import { sendMessageNotifications } from './sendNotificationsOnMessage';

async function notifyUsersOnReply(message: IMessage, replies: IUser['_id'][]) {
	// skips this callback if the message was edited
	if (isEditedMessage(message)) {
		return message;
	}

	await updateThreadUsersSubscriptions(message, replies);

	return message;
}

const notification = async (message: IMessage, room: IRoom, replies: string[]) => {
	// skips this callback if the message was edited
	if (isEditedMessage(message)) {
		return message;
	}

	// will send a notification to everyone who replied/followed the thread except the owner of the message
	await sendMessageNotifications(message, room, replies);

	return message;
};

export async function processThreads(message: IMessage, room: IRoom, options?: SendMessageOptions) {
	if (!message.tmid) {
		return message;
	}

	const parentMessage = await Messages.findOneById(message.tmid);
	if (!parentMessage) {
		return message;
	}

	const { mentionIds } = await getMentions(message);
	const counted = Boolean(options?.matrixDevice && message.content?.algorithm === 'm.megolm.v1.aes-sha2');
	const firstReply = !parentMessage.tcount || (counted && parentMessage.tcount === 1);

	const replies = [
		...new Set([
			...((firstReply ? [parentMessage.u._id] : parentMessage.replies) || []),
			...(firstReply && room.t === 'd' && room.uids ? room.uids : []),
			...mentionIds,
		]),
	].filter((userId) => userId !== message.u._id);

	await notifyUsersOnReply(message, replies);
	await reply({ tmid: message.tmid, counted }, message, parentMessage, replies);

	if (!isEditedMessage(message)) {
		callbacks.runAsync('afterReadMessages', room, { uid: message.u._id, tmid: message.tmid });
	}

	if (!options?.skipNotifications) {
		await notification(message, room, replies);
	}
	void notifyOnMessageChange({
		id: message.tmid,
	});

	return message;
}

settings.watch<boolean>('Threads_enabled', (value) => {
	if (!value) {
		callbacks.remove('afterSaveMessage', 'threads-after-save-message');
		return;
	}
	callbacks.add(
		'afterSaveMessage',
		async (message, { room, options }) => {
			return processThreads(message, room, options);
		},
		callbacks.priority.LOW,
		'threads-after-save-message',
	);
});
