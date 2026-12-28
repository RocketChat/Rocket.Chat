import type { IRoom, ISubscription, IUser } from '@rocket.chat/core-typings';
import { Subscriptions } from '@rocket.chat/models';

import { hasPermissionAsync } from '../../lib/authorization/hasPermission';

export const OTHER_USER_SUBSCRIPTION_PROJECTION = {
	_id: 1,
	_updatedAt: 1,
	rid: 1,
	name: 1,
	fname: 1,
	t: 1,
	u: 1,
	open: 1,
	ts: 1,
	ls: 1,
	lr: 1,
	alert: 1,
	unread: 1,
	userMentions: 1,
	groupMentions: 1,
	f: 1,
	category: 1,
	hideUnreadStatus: 1,
	hideMentionStatus: 1,
	teamMain: 1,
	teamId: 1,
	roles: 1,
	archived: 1,
	audioNotificationValue: 1,
	desktopNotifications: 1,
	mobilePushNotifications: 1,
	emailNotifications: 1,
	disableNotifications: 1,
	muteGroupMentions: 1,
	desktopPrefOrigin: 1,
	mobilePrefOrigin: 1,
	emailPrefOrigin: 1,
	unreadAlert: 1,
	autoTranslate: 1,
	autoTranslateLanguage: 1,
} as const;

export type GetSubscriptionForUserResult = { allowed: false } | { allowed: true; subscription: ISubscription | null };

export async function getSubscriptionForUser(
	roomId: IRoom['_id'],
	requesterId: IUser['_id'],
	targetUserId?: IUser['_id'],
): Promise<GetSubscriptionForUserResult> {
	const resolvedUserId = targetUserId || requesterId;
	if (resolvedUserId === requesterId) {
		const subscription = await Subscriptions.findOneByRoomIdAndUserId(roomId, resolvedUserId);
		return { allowed: true, subscription };
	}

	if (!(await hasPermissionAsync(requesterId, 'view-other-user-channels'))) {
		return { allowed: false };
	}

	const subscription = await Subscriptions.findOneByRoomIdAndUserId(roomId, resolvedUserId, {
		projection: OTHER_USER_SUBSCRIPTION_PROJECTION,
	});
	return { allowed: true, subscription };
}
