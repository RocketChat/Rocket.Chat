import {
	type IMessage,
	type ISubscription,
	type IUser,
	type IRoom,
	type NotificationItem,
	isEditedMessage,
	type AtLeast,
} from '@rocket.chat/core-typings';
import type { SubscriptionAggregation } from '@rocket.chat/model-typings';
import { Subscriptions, Users } from '@rocket.chat/models';
import moment from 'moment';
import type { RootFilterOperators } from 'mongodb';

import { shortnameToUnicode } from '../../../lib/emoji-native/shortnameToUnicode';
import { hasPermissionAsync } from '../../lib/authorization/hasPermission';
import { callbacks } from '../../lib/callbacks';
import { parseMessageTextPerUser, replaceMentionedUsernamesWithFullNames } from '../../lib/notifications/message';
import { notifyDesktopUser, shouldNotifyDesktop } from '../../lib/notifications/message/desktop';
import { getEmailData, shouldNotifyEmail } from '../../lib/notifications/message/email';
import { messageContainsHighlight } from '../../lib/notifications/message/messageContainsHighlight';
import { getPushData, shouldNotifyMobile } from '../../lib/notifications/message/mobile';
import { Notification } from '../../lib/notifications/queue/NotificationQueue';
import { roomCoordinator } from '../../lib/rooms/roomCoordinator';
import { settings } from '../../settings';
import { getMentions } from './notifyUsersOnMessage';

type WithRequiredProperty<Type, Key extends keyof Type> = Type & {
	[Property in Key]-?: Type[Property];
};

const getEmailNotificationItem = async ({
	emails,
	message,
	receiver,
	sender,
	subscription,
	room,
	hasMentionToUser,
}: {
	emails: NonNullable<NonNullable<SubscriptionAggregation['receiver'][0]>['emails']>;
	message: AtLeast<IMessage, '_id' | 'u' | 'msg' | 't' | 'attachments'>;
	receiver: NonNullable<SubscriptionAggregation['receiver'][0]>;
	sender: Pick<IUser, '_id' | 'name' | 'username'>;
	subscription: SubscriptionAggregation;
	room: IRoom;
	hasMentionToUser: boolean;
}): Promise<NotificationItem | undefined> => {
	const email = emails.find(({ verified }) => verified);
	if (!email) {
		return;
	}

	const messageWithUnicode = message.msg ? shortnameToUnicode(message.msg) : message.msg;
	const firstAttachment = message.attachments?.[0];

	const convertedFirstAttachment = firstAttachment
		? {
				...firstAttachment,
				description: typeof firstAttachment.description === 'string' ? shortnameToUnicode(firstAttachment.description) : undefined,
				text: typeof firstAttachment.text === 'string' ? shortnameToUnicode(firstAttachment.text) : undefined,
			}
		: undefined;

	const attachments = convertedFirstAttachment ? [convertedFirstAttachment, ...(message.attachments?.slice(1) ?? [])] : [];

	return {
		type: 'email',
		data: await getEmailData({
			message: {
				...message,
				msg: messageWithUnicode,
				...(attachments.length > 0 ? { attachments } : {}),
			},
			receiver,
			sender,
			subscription,
			room,
			emailAddress: email.address,
			hasMentionToUser,
		}),
	};
};

export const sendNotification = async ({
	subscription,
	sender,
	hasReplyToThread,
	hasMentionToAll,
	hasMentionToHere,
	message,
	notificationMessage,
	room,
	mentionIds,
	disableAllMessageNotifications,
}: {
	subscription: SubscriptionAggregation;
	sender: Pick<IUser, '_id' | 'name' | 'username'>;

	hasReplyToThread: boolean;
	hasMentionToAll: boolean;
	hasMentionToHere: boolean;
	message: AtLeast<IMessage, '_id' | 'u' | 'msg' | 't' | 'attachments'>;
	notificationMessage: string;
	room: IRoom;
	mentionIds: string[];
	disableAllMessageNotifications: boolean;
}) => {
	if (settings.get<boolean>('Troubleshoot_Disable_Notifications') === true) {
		return;
	}

	// don't notify the sender
	if (subscription.u._id === sender._id) {
		return;
	}

	const hasMentionToUser = mentionIds.includes(subscription.u._id);

	// mute group notifications (@here and @all) if not directly mentioned as well
	if (!hasMentionToUser && !hasReplyToThread && subscription.muteGroupMentions && (hasMentionToAll || hasMentionToHere)) {
		return;
	}

	if (!subscription.receiver) {
		subscription.receiver = [
			await Users.findOneById(subscription.u._id, {
				projection: {
					'active': 1,
					'emails': 1,
					'language': 1,
					'status': 1,
					'statusConnection': 1,
					'username': 1,
					'settings.preferences.enableMobileRinging': 1,
				},
			}),
		];
	}

	const [receiver] = subscription.receiver;

	if (!receiver) {
		throw new Error('receiver not found');
	}

	const roomType = room.t;
	// If the user doesn't have permission to view direct messages, don't send notification of direct messages.
	if (roomType === 'd' && !(await hasPermissionAsync(subscription.u._id, 'view-d-room'))) {
		return;
	}

	const isThread = !!message.tmid && !message.tshow;
	const isVideoConf = message.t === 'videoconf';

	notificationMessage = await parseMessageTextPerUser(notificationMessage, message, receiver);

	const isHighlighted = messageContainsHighlight(message, subscription.userHighlights);

	const { desktopNotifications, mobilePushNotifications, emailNotifications } = subscription;

	// A room opt-in can select a subscription for just one channel. Check each channel before delivery.
	const needsRoomOptIn = disableAllMessageNotifications && !hasMentionToUser && !isHighlighted && !hasReplyToThread;
	const canNotify = (preference: ISubscription['desktopNotifications'], origin: ISubscription['desktopPrefOrigin']) =>
		!needsRoomOptIn || (preference === 'all' && origin !== 'user');

	if (
		canNotify(desktopNotifications, subscription.desktopPrefOrigin) &&
		shouldNotifyDesktop({
			disableAllMessageNotifications,
			status: receiver.status ?? 'offline',
			statusConnection: receiver.statusConnection ?? 'offline',
			desktopNotifications,
			hasMentionToAll,
			hasMentionToHere,
			isHighlighted,
			hasMentionToUser,
			hasReplyToThread,
			roomType,
			isThread,
		})
	) {
		await notifyDesktopUser({
			notificationMessage,
			userId: subscription.u._id,
			user: sender,
			message,
			room,
			audioNotificationValue: subscription.audioNotificationValue,
		});
	}

	const queueItems: NotificationItem[] = [];

	if (
		canNotify(mobilePushNotifications, subscription.mobilePrefOrigin) &&
		shouldNotifyMobile({
			disableAllMessageNotifications,
			mobilePushNotifications,
			hasMentionToAll,
			isHighlighted,
			hasMentionToUser,
			hasReplyToThread,
			roomType,
			isThread,
			isVideoConf,
			userPreferences: receiver.settings?.preferences,
			roomUids: room.uids,
		})
	) {
		queueItems.push({
			type: 'push',
			data: await getPushData({
				notificationMessage,
				room,
				message,
				userId: subscription.u._id,
				senderUsername: sender.username,
				senderName: sender.name,
				receiver,
			}),
		});
	}

	if (
		receiver.emails &&
		canNotify(emailNotifications, subscription.emailPrefOrigin) &&
		shouldNotifyEmail({
			disableAllMessageNotifications,
			statusConnection: receiver.statusConnection,
			emailNotifications,
			isHighlighted,
			hasMentionToUser,
			hasMentionToAll,
			hasReplyToThread,
			roomType,
			isThread,
		})
	) {
		const emailItem = await getEmailNotificationItem({
			emails: receiver.emails,
			message,
			receiver,
			sender,
			subscription,
			room,
			hasMentionToUser,
		});

		if (emailItem) {
			queueItems.push(emailItem);
		}
	}

	if (queueItems.length) {
		void Notification.scheduleItem({
			user: receiver,
			uid: subscription.u._id,
			rid: room._id,
			mid: message._id,
			items: queueItems,
		});
	}
};

export async function sendMessageNotifications(message: IMessage, room: IRoom, usersInThread: string[] = []) {
	if (settings.get<boolean>('Troubleshoot_Disable_Notifications') === true) {
		return;
	}

	const sender = await roomCoordinator.getRoomDirectives(room.t).getMsgSender(message);
	if (!sender) {
		return message;
	}

	const { toAll: hasMentionToAll, toHere: hasMentionToHere, mentionIds } = await getMentions(message);

	const mentionIdsWithoutGroups = [...mentionIds];

	// getMentions removes `all` and `here` from mentionIds so we need to add them back for compatibility
	if (hasMentionToAll) {
		mentionIds.push('all');
	}
	if (hasMentionToHere) {
		mentionIds.push('here');
	}

	// add users in thread to mentions array because they follow the same rules
	mentionIds.push(...usersInThread);

	let notificationMessage = await callbacks.run('beforeSendMessageNotifications', message.msg);
	if (mentionIds.length > 0 && settings.get('UI_Use_Real_Name')) {
		notificationMessage = replaceMentionedUsernamesWithFullNames(message.msg, message.mentions ?? []);
	}

	// Don't fetch all users if room exceeds max members
	const maxMembersForNotification = settings.get<number>('Notifications_Max_Room_Members');
	const roomMembersCount = await Users.countRoomMembers(room._id);
	const disableAllMessageNotifications = roomMembersCount > maxMembersForNotification && maxMembersForNotification !== 0;

	const query: WithRequiredProperty<RootFilterOperators<ISubscription>, '$or'> = {
		rid: room._id,
		status: { $ne: 'BANNED' },
		ignored: { $ne: sender._id },
		disableNotifications: { $ne: true },
		$or: [{ 'userHighlights.0': { $exists: 1 } }, ...(usersInThread.length > 0 ? [{ 'u._id': { $in: usersInThread } }] : [])],
	} as const;

	const notificationFieldByKind = {
		desktop: 'desktopNotifications',
		mobile: 'mobilePushNotifications',
		email: 'emailNotifications',
	} as const;

	const serverPreferenceByKind = {
		desktop: 'Accounts_Default_User_Preferences_desktopNotifications',
		mobile: 'Accounts_Default_User_Preferences_pushNotifications',
		email: 'Accounts_Default_User_Preferences_emailNotificationMode',
	} as const;

	const directMentions = { 'u._id': { $in: mentionIdsWithoutGroups } };
	(['desktop', 'mobile', 'email'] as const).forEach((kind) => {
		if (kind === 'mobile' && settings.get('Push_enable') !== true) {
			return;
		}

		const notificationField = notificationFieldByKind[kind];

		query.$or.push({
			[notificationField]: 'all',
			...(disableAllMessageNotifications ? { [`${kind}PrefOrigin`]: { $ne: 'user' } } : {}),
		});

		const hasGroupMention = hasMentionToAll || (kind === 'desktop' && hasMentionToHere);
		const notifyAllMentions = !disableAllMessageNotifications && (room.t === 'd' || hasGroupMention);

		if (notifyAllMentions) {
			query.$or.push({ [notificationField]: 'mentions' });
		} else if (mentionIdsWithoutGroups.length > 0) {
			// Above the limit, account-level "all" still allows a direct mention.
			query.$or.push({
				[notificationField]: disableAllMessageNotifications ? { $in: ['mentions', 'all'] } : 'mentions',
				...directMentions,
			});
		}

		const serverPreference = settings.get(serverPreferenceByKind[kind]);
		if (serverPreference !== 'all' && serverPreference !== 'mentions') {
			return;
		}

		if (notifyAllMentions || (!disableAllMessageNotifications && serverPreference === 'all')) {
			query.$or.push({ [notificationField]: { $exists: false } });
		} else if (mentionIdsWithoutGroups.length > 0) {
			query.$or.push({ [notificationField]: { $exists: false }, ...directMentions });
		}
	});

	const subscriptions = await Subscriptions.findNotificationRecipients(query);

	subscriptions.forEach(
		(subscription) =>
			void sendNotification({
				subscription,
				sender,
				hasMentionToAll,
				hasMentionToHere,
				message,
				notificationMessage,
				room,
				mentionIds,
				disableAllMessageNotifications,
				hasReplyToThread: usersInThread?.includes(subscription.u._id),
			}),
	);

	return {
		sender,
		hasMentionToAll,
		hasMentionToHere,
		notificationMessage,
		mentionIds,
		mentionIdsWithoutGroups,
	};
}

export async function sendAllNotifications(message: IMessage, room: IRoom) {
	if (settings.get<boolean>('Troubleshoot_Disable_Notifications') === true) {
		return message;
	}

	// threads
	if (message.tmid) {
		return message;
	}
	// skips this callback if the message was edited
	if (isEditedMessage(message)) {
		return message;
	}

	if (message.ts && Math.abs(moment(message.ts).diff(new Date())) > 60000) {
		return message;
	}

	if (room?.t == null) {
		return message;
	}

	await sendMessageNotifications(message, room);

	return message;
}

settings.watch('Troubleshoot_Disable_Notifications', (value) => {
	if (value) {
		return callbacks.remove('afterSaveMessage', 'sendNotificationsOnMessage');
	}

	callbacks.add(
		'afterSaveMessage',
		(message, { room, options }) => {
			if (options?.skipNotifications) {
				return message;
			}

			return sendAllNotifications(message, room);
		},
		callbacks.priority.LOW,
		'sendNotificationsOnMessage',
	);
});
