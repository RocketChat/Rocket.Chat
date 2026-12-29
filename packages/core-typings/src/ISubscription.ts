import * as z from 'zod';

import { IRocketChatRecordSchema } from './IRocketChatRecord';
import { IUserSchema } from './IUser';
import { RoomTypeSchema } from './RoomType';
import { TimestampSchema } from './utils';

const OldKeySchema = z.object({ e2eKeyId: z.string(), ts: TimestampSchema, E2EKey: z.string() });

export const SubscriptionStatusSchema = z.enum(['INVITED', 'BANNED']);

export type SubscriptionStatus = z.infer<typeof SubscriptionStatusSchema>;

const NotificationPreferenceSchema = z.enum(['all', 'mentions', 'nothing']);
const PrefOriginSchema = z.enum(['subscription', 'user']);

export const ISubscriptionSchema = z.object({
	...IRocketChatRecordSchema.shape,
	get u() {
		return IUserSchema.pick({ _id: true, username: true, name: true });
	},
	get v() {
		return IUserSchema.pick({ _id: true, username: true, name: true, status: true }).extend({ token: z.string().optional() }).optional();
	},
	rid: z.string(),
	open: z.boolean(),
	ts: TimestampSchema,

	name: z.string(),

	alert: z.boolean().optional(),
	unread: z.number(),
	t: RoomTypeSchema,
	ls: TimestampSchema.optional(),
	manualUnread: z.object({ anchorId: z.string(), markedAt: TimestampSchema }).optional(),
	f: z.boolean().optional(),
	category: z.string().optional(),
	lr: TimestampSchema.optional(),
	hideUnreadStatus: z.literal(true).optional(),
	hideMentionStatus: z.literal(true).optional(),
	teamMain: z.boolean().optional(),
	teamId: z.string().optional(),

	userMentions: z.number(),
	groupMentions: z.number(),

	broadcast: z.literal(true).optional(),
	tunread: z.array(z.string()).optional(),
	tunreadGroup: z.array(z.string()).optional(),
	tunreadUser: z.array(z.string()).optional(),

	prid: z.string().optional(),

	roles: z.array(z.string()).optional(),

	onHold: z.boolean().optional(),
	encrypted: z.boolean().optional(),
	E2EKey: z.string().optional(),
	E2ESuggestedKey: z.string().optional(),
	unreadAlert: z.enum(['default', 'all', 'mentions', 'nothing']).optional(),

	fname: z.string().optional(),

	code: z.unknown().optional(),
	archived: z.boolean().optional(),
	audioNotificationValue: z.string().optional(),
	desktopNotifications: NotificationPreferenceSchema.optional(),
	mobilePushNotifications: NotificationPreferenceSchema.optional(),
	emailNotifications: NotificationPreferenceSchema.optional(),
	userHighlights: z.array(z.string()).optional(),
	blocked: z.unknown().optional(),
	blocker: z.unknown().optional(),
	autoTranslate: z.boolean().optional(),
	autoTranslateLanguage: z.string().optional(),
	disableNotifications: z.boolean().optional(),
	muteGroupMentions: z.boolean().optional(),
	ignored: z.array(z.string()).optional(),

	department: z.unknown().optional(),

	draft: z.string().optional(),
	threadDrafts: z.record(z.string(), z.string()).optional(),

	desktopPrefOrigin: PrefOriginSchema.optional(),
	mobilePrefOrigin: PrefOriginSchema.optional(),
	emailPrefOrigin: PrefOriginSchema.optional(),

	/* @deprecated */
	customFields: z.record(z.string(), z.any()).optional(),
	oldRoomKeys: z.array(OldKeySchema).optional(),
	suggestedOldRoomKeys: z.array(OldKeySchema).optional(),

	status: SubscriptionStatusSchema.optional(),
	get inviter() {
		return IUserSchema.pick({ _id: true, username: true, name: true }).required({ _id: true, username: true }).optional();
	},

	abacLastTimeChecked: TimestampSchema.optional(),
});

export type ISubscription = z.infer<typeof ISubscriptionSchema>;

export interface IInviteSubscription extends ISubscription {
	status: 'INVITED';
	inviter: NonNullable<ISubscription['inviter']>;
}

export const isInviteSubscription = (subscription: ISubscription): subscription is IInviteSubscription => {
	return subscription?.status === 'INVITED' && !!subscription.inviter;
};

export interface IBannedSubscription extends ISubscription {
	status: 'BANNED';
}

export const isBannedSubscription = <T extends Pick<ISubscription, 'status'>>(
	subscription: T,
): subscription is T & { status: 'BANNED' } => {
	return subscription?.status === 'BANNED';
};
