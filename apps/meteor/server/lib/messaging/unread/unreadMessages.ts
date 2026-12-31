import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { Messages, Subscriptions } from '@rocket.chat/models';

import { notifyOnSubscriptionChangedByRoomIdAndUserId } from '../../notifyListener';
import logger from './logger';

export const unreadMessages = async (userId: string, firstUnreadMessage?: Pick<IMessage, '_id'>, room?: IRoom['_id']): Promise<void> => {
	if (room && typeof room === 'string') {
		const lastMessage = (
			await Messages.findVisibleByRoomId(room, {
				limit: 1,
				sort: { ts: -1 },
			}).toArray()
		)[0];

		if (!lastMessage) {
			throw new ClientSafeError('error-no-message-for-unread', 'There are no messages to mark unread', {
				method: 'unreadMessages',
				action: 'Unread_messages',
			});
		}

		const setAsUnreadResponse = await Subscriptions.setAsUnreadByRoomIdAndUserId(lastMessage.rid, userId, lastMessage.ts, lastMessage._id);
		if (setAsUnreadResponse.modifiedCount) {
			void notifyOnSubscriptionChangedByRoomIdAndUserId(lastMessage.rid, userId);
		}

		return;
	}

	if (typeof firstUnreadMessage?._id !== 'string') {
		throw new ClientSafeError('error-action-not-allowed', 'Not allowed', {
			method: 'unreadMessages',
			action: 'Unread_messages',
		});
	}

	const originalMessage = await Messages.findOneById(firstUnreadMessage._id, {
		projection: {
			_id: 1,
			u: 1,
			rid: 1,
			ts: 1,
		},
	});
	if (!originalMessage || userId === originalMessage.u._id) {
		throw new ClientSafeError('error-action-not-allowed', 'Not allowed', {
			method: 'unreadMessages',
			action: 'Unread_messages',
		});
	}
	const lastSeen = (await Subscriptions.findOneByRoomIdAndUserId(originalMessage.rid, userId))?.ls;
	if (!lastSeen) {
		throw new ClientSafeError('error-subscription-not-found', 'Subscription not found', {
			method: 'unreadMessages',
			action: 'Unread_messages',
		});
	}

	if (originalMessage.ts >= lastSeen) {
		return logger.debug('Provided message is already marked as unread');
	}

	logger.debug({
		msg: 'Updating unread message as the first unread',
		timestamp: originalMessage.ts,
	});
	const setAsUnreadResponse = await Subscriptions.setAsUnreadByRoomIdAndUserId(
		originalMessage.rid,
		userId,
		originalMessage.ts,
		originalMessage._id,
	);
	if (setAsUnreadResponse.modifiedCount) {
		void notifyOnSubscriptionChangedByRoomIdAndUserId(originalMessage.rid, userId);
	}
};
