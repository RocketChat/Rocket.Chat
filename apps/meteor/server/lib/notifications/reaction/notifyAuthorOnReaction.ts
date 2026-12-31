import type { IMessage, IRoom, IUser } from '@rocket.chat/core-typings';
import { Subscriptions, Users } from '@rocket.chat/models';

import { shortnameToUnicode } from '../../../../lib/emoji-native/shortnameToUnicode';
import { settings } from '../../../settings';
import { i18n } from '../../i18n';
import { getUserPreference } from '../../utils/lib/getUserPreference';
import { parseMessageTextPerUser } from '../message';
import { notifyDesktopUser, shouldNotifyDesktop } from '../message/desktop';

export async function notifyAuthorOnReaction(
	message: IMessage,
	{ user, reaction, room }: { user: IUser; reaction: string; room: IRoom },
): Promise<IMessage> {
	if (settings.get<boolean>('Troubleshoot_Disable_Notifications') === true) {
		return message;
	}

	if (user._id === message.u._id) {
		return message;
	}

	const author = await Users.findOneActiveById<Pick<IUser, '_id' | 'language' | 'status' | 'statusConnection' | 'settings'>>(
		message.u._id,
		{
			projection: { 'language': 1, 'status': 1, 'statusConnection': 1, 'settings.preferences.receiveReactionNotifications': 1 },
		},
	);
	if (!author) {
		return message;
	}

	if (!(await getUserPreference(author, 'receiveReactionNotifications'))) {
		return message;
	}

	const subscription = await Subscriptions.findOneByRoomIdAndUserId(room._id, author._id, {
		projection: { desktopNotifications: 1, disableNotifications: 1, audioNotificationValue: 1, ignored: 1 },
	});
	if (!subscription || subscription.disableNotifications || subscription.ignored?.includes(user._id)) {
		return message;
	}

	if (
		!shouldNotifyDesktop({
			disableAllMessageNotifications: false,
			status: author.status ?? 'offline',
			statusConnection: author.statusConnection ?? 'offline',
			desktopNotifications: subscription.desktopNotifications,
			hasMentionToAll: false,
			hasMentionToHere: false,
			isHighlighted: false,
			hasMentionToUser: false,
			hasReplyToThread: false,
			roomType: room.t,
			isThread: false,
		})
	) {
		return message;
	}

	const reactorName = (settings.get<boolean>('UI_Use_Real_Name') && user.name) || user.username;
	const messageExcerpt =
		message.t === 'e2e'
			? i18n.t('Encrypted_message', { lng: author.language })
			: await parseMessageTextPerUser(message.msg, message, author);
	const { t: _type, content: _encryptedContent, ...messageWithoutE2EContent } = message;

	await notifyDesktopUser({
		userId: author._id,
		user,
		message: { ...messageWithoutE2EContent, u: { _id: user._id, username: user.username as string, name: user.name } },
		room,
		notificationMessage: i18n.t('Reaction_Notification', {
			name: reactorName,
			reaction: shortnameToUnicode(reaction),
			message: messageExcerpt,
			lng: author.language,
			interpolation: { escapeValue: false },
		}),
		notificationMessageNamesSender: true,
		audioNotificationValue: subscription.audioNotificationValue,
	});

	return message;
}
