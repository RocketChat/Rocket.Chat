import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { createPredicateFromFilter } from '@rocket.chat/mongo-adapter';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsValues: Record<string, unknown> = {};
const hasPermissionAsync = sinon.stub();
const parseMessageTextPerUser = sinon.stub();
const shouldNotifyDesktop = sinon.stub();
const notifyDesktopUser = sinon.stub();
const shouldNotifyMobile = sinon.stub();
const getPushData = sinon.stub();
const shouldNotifyEmail = sinon.stub();
const getEmailData = sinon.stub();
const messageContainsHighlight = sinon.stub();
const scheduleItem = sinon.stub();
const shortnameToUnicode = sinon.stub();
const getMentions = sinon.stub();
const callbacksRun = sinon.stub();
const getMsgSender = sinon.stub();

const usersFindOneById = sinon.stub();
const usersCountRoomMembers = sinon.stub();
const findNotificationRecipients = sinon.stub();

let sendNotification: any;
let sendMessageNotifications: any;

const sender = { _id: 'sender-id', name: 'Sender', username: 'sender' };
const room = { _id: 'room-id', t: 'c', uids: ['sender-id', 'receiver-id'] };
const receiver = {
	username: 'receiver',
	status: 'online',
	statusConnection: 'online',
	emails: [
		{ address: 'unverified@x.com', verified: false },
		{ address: 'first@x.com', verified: true },
		{ address: 'second@x.com', verified: true },
	],
	settings: { preferences: { enableMobileRinging: true } },
};

describe('sendNotification', () => {
	before(async () => {
		mock.module('./notifyUsersOnMessage', { exports: { getMentions } });
		mock.module('../../../lib/emoji-native/shortnameToUnicode', { exports: { shortnameToUnicode } });
		mock.module('../../lib/authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../../lib/callbacks', { exports: { callbacks: { run: callbacksRun } } });
		mock.module('../../lib/notifications/message', {
			exports: { parseMessageTextPerUser, replaceMentionedUsernamesWithFullNames: sinon.stub() },
		});
		mock.module('../../lib/notifications/message/desktop', { exports: { notifyDesktopUser, shouldNotifyDesktop } });
		mock.module('../../lib/notifications/message/email', { exports: { getEmailData, shouldNotifyEmail } });
		mock.module('../../lib/notifications/message/messageContainsHighlight', { exports: { messageContainsHighlight } });
		mock.module('../../lib/notifications/message/mobile', { exports: { getPushData, shouldNotifyMobile } });
		mock.module('../../lib/notifications/queue/NotificationQueue', { exports: { Notification: { scheduleItem } } });
		mock.module('../../lib/rooms/roomCoordinator', {
			exports: { roomCoordinator: { getRoomDirectives: () => ({ getMsgSender }) } },
		});
		mock.module('../../settings', { exports: { settings: { get: (key: string) => settingsValues[key], watch: sinon.stub() } } });
		({ sendNotification, sendMessageNotifications } = await import('./sendNotificationsOnMessage'));
	});

	after(() => mock.restoreAll());

	let subscription: any;
	let message: any;
	let params: any;

	before(() => {
		mockModel('Users', { findOneById: usersFindOneById, countRoomMembers: usersCountRoomMembers });
		mockModel('Subscriptions', { findNotificationRecipients });
	});

	beforeEach(() => {
		settingsValues.Troubleshoot_Disable_Notifications = false;
		hasPermissionAsync.reset();
		hasPermissionAsync.resolves(true);
		parseMessageTextPerUser.reset();
		parseMessageTextPerUser.resolves('parsed message');
		shouldNotifyDesktop.reset();
		shouldNotifyDesktop.returns(false);
		notifyDesktopUser.reset();
		shouldNotifyMobile.reset();
		shouldNotifyMobile.returns(false);
		getPushData.reset();
		getPushData.resolves({ push: true });
		shouldNotifyEmail.reset();
		shouldNotifyEmail.returns(false);
		getEmailData.reset();
		getEmailData.resolves({ email: true });
		messageContainsHighlight.reset();
		messageContainsHighlight.returns(false);
		scheduleItem.reset();
		shortnameToUnicode.reset();
		shortnameToUnicode.callsFake((text: string) => `unicode(${text})`);
		usersFindOneById.reset();

		subscription = {
			u: { _id: 'receiver-id' },
			rid: 'room-id',
			desktopNotifications: 'all',
			mobilePushNotifications: 'mentions',
			emailNotifications: 'nothing',
			userHighlights: ['word'],
			audioNotificationValue: 'beep',
			receiver: [receiver],
		};
		message = { _id: 'message-id', u: { _id: 'sender-id' }, msg: ':smile: hi', t: undefined, attachments: undefined };
		params = {
			subscription,
			sender,
			hasReplyToThread: false,
			hasMentionToAll: false,
			hasMentionToHere: false,
			message,
			notificationMessage: 'raw message',
			room,
			mentionIds: [],
			disableAllMessageNotifications: false,
		};
	});

	it('should do nothing when notifications are disabled by troubleshooting', async () => {
		settingsValues.Troubleshoot_Disable_Notifications = true;
		shouldNotifyDesktop.returns(true);

		await sendNotification(params);

		expect(parseMessageTextPerUser.called).to.equal(false);
		expect(notifyDesktopUser.called).to.equal(false);
		expect(scheduleItem.called).to.equal(false);
	});

	it('should not notify the sender', async () => {
		subscription.u._id = 'sender-id';
		shouldNotifyDesktop.returns(true);

		await sendNotification(params);

		expect(parseMessageTextPerUser.called).to.equal(false);
		expect(notifyDesktopUser.called).to.equal(false);
	});

	it('should not notify a user who muted group mentions for an @all mention', async () => {
		subscription.muteGroupMentions = true;
		delete subscription.receiver;

		await sendNotification({ ...params, hasMentionToAll: true });

		expect(usersFindOneById.called).to.equal(false);
		expect(parseMessageTextPerUser.called).to.equal(false);
	});

	it('should not notify a user who muted group mentions for an @here mention', async () => {
		subscription.muteGroupMentions = true;

		await sendNotification({ ...params, hasMentionToHere: true });

		expect(parseMessageTextPerUser.called).to.equal(false);
	});

	it('should notify a user who muted group mentions when also mentioned directly', async () => {
		subscription.muteGroupMentions = true;

		await sendNotification({ ...params, hasMentionToAll: true, mentionIds: ['receiver-id'] });

		expect(parseMessageTextPerUser.calledOnce).to.equal(true);
	});

	it('should notify a user who muted group mentions when it is a reply to their thread', async () => {
		subscription.muteGroupMentions = true;

		await sendNotification({ ...params, hasMentionToAll: true, hasReplyToThread: true });

		expect(parseMessageTextPerUser.calledOnce).to.equal(true);
	});

	it('should load the receiver when the subscription does not carry it', async () => {
		delete subscription.receiver;
		usersFindOneById.resolves(receiver);

		await sendNotification(params);

		expect(
			usersFindOneById.calledOnceWithExactly('receiver-id', {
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
		).to.equal(true);
		expect(subscription.receiver).to.deep.equal([receiver]);
		expect(parseMessageTextPerUser.calledOnceWithExactly('raw message', message, receiver)).to.equal(true);
	});

	it('should throw when the receiver is not found', async () => {
		delete subscription.receiver;
		usersFindOneById.resolves(null);

		await expect(sendNotification(params)).to.be.rejectedWith('receiver not found');
	});

	it('should not notify about a direct message a user lacks view-d-room permission for', async () => {
		hasPermissionAsync.resolves(false);
		shouldNotifyDesktop.returns(true);

		await sendNotification({ ...params, room: { ...room, t: 'd' } });

		expect(hasPermissionAsync.calledOnceWithExactly('receiver-id', 'view-d-room')).to.equal(true);
		expect(parseMessageTextPerUser.called).to.equal(false);
		expect(notifyDesktopUser.called).to.equal(false);
	});

	it('should not check view-d-room outside direct messages', async () => {
		await sendNotification(params);

		expect(hasPermissionAsync.called).to.equal(false);
	});

	it('should notify the desktop with the message parsed for the receiver', async () => {
		shouldNotifyDesktop.returns(true);
		messageContainsHighlight.returns(true);

		await sendNotification({ ...params, mentionIds: ['receiver-id'], hasMentionToHere: true });

		expect(messageContainsHighlight.calledOnceWithExactly(message, ['word'])).to.equal(true);
		expect(
			shouldNotifyDesktop.calledOnceWithExactly({
				disableAllMessageNotifications: false,
				status: 'online',
				statusConnection: 'online',
				desktopNotifications: 'all',
				hasMentionToAll: false,
				hasMentionToHere: true,
				isHighlighted: true,
				hasMentionToUser: true,
				hasReplyToThread: false,
				roomType: 'c',
				isThread: false,
			}),
		).to.equal(true);
		expect(
			notifyDesktopUser.calledOnceWithExactly({
				notificationMessage: 'parsed message',
				userId: 'receiver-id',
				user: sender,
				message,
				room,
				audioNotificationValue: 'beep',
			}),
		).to.equal(true);
		expect(scheduleItem.called).to.equal(false);
	});

	it('should treat a receiver without status as offline and a thread message as a thread', async () => {
		subscription.receiver = [{ username: 'receiver' }];
		message.tmid = 'thread-id';

		await sendNotification(params);

		expect(shouldNotifyDesktop.firstCall.args[0]).to.include({ status: 'offline', statusConnection: 'offline', isThread: true });
		expect(shouldNotifyMobile.firstCall.args[0]).to.include({ isThread: true });
		expect(shouldNotifyEmail.called).to.equal(false);
	});

	it('should not treat a thread message shown in the room as a thread', async () => {
		message.tmid = 'thread-id';
		message.tshow = true;

		await sendNotification(params);

		expect(shouldNotifyDesktop.firstCall.args[0]).to.include({ isThread: false });
	});

	it('should schedule a push notification', async () => {
		shouldNotifyMobile.returns(true);
		message.t = 'videoconf';

		await sendNotification(params);

		expect(
			shouldNotifyMobile.calledOnceWithExactly({
				disableAllMessageNotifications: false,
				mobilePushNotifications: 'mentions',
				hasMentionToAll: false,
				isHighlighted: false,
				hasMentionToUser: false,
				hasReplyToThread: false,
				roomType: 'c',
				isThread: false,
				isVideoConf: true,
				userPreferences: { enableMobileRinging: true },
				roomUids: ['sender-id', 'receiver-id'],
			}),
		).to.equal(true);
		expect(
			getPushData.calledOnceWithExactly({
				notificationMessage: 'parsed message',
				room,
				message,
				userId: 'receiver-id',
				senderUsername: 'sender',
				senderName: 'Sender',
				receiver,
			}),
		).to.equal(true);
		expect(
			scheduleItem.calledOnceWithExactly({
				user: receiver,
				uid: 'receiver-id',
				rid: 'room-id',
				mid: 'message-id',
				items: [{ type: 'push', data: { push: true } }],
			}),
		).to.equal(true);
	});

	it('should not check email preferences for a receiver without emails', async () => {
		subscription.receiver = [{ ...receiver, emails: undefined }];

		await sendNotification(params);

		expect(shouldNotifyEmail.called).to.equal(false);
	});

	it('should pass the email decision inputs to shouldNotifyEmail', async () => {
		await sendNotification({ ...params, hasReplyToThread: true, disableAllMessageNotifications: true });

		expect(
			shouldNotifyEmail.calledOnceWithExactly({
				disableAllMessageNotifications: true,
				statusConnection: 'online',
				emailNotifications: 'nothing',
				isHighlighted: false,
				hasMentionToUser: false,
				hasMentionToAll: false,
				hasReplyToThread: true,
				roomType: 'c',
				isThread: false,
			}),
		).to.equal(true);
		expect(getEmailData.called).to.equal(false);
		expect(scheduleItem.called).to.equal(false);
	});

	it('should schedule one email to the first verified address with emoji converted', async () => {
		shouldNotifyEmail.returns(true);

		await sendNotification({ ...params, mentionIds: ['receiver-id'] });

		expect(getEmailData.calledOnce).to.equal(true);
		expect(getEmailData.firstCall.args[0]).to.deep.equal({
			message: { ...message, msg: 'unicode(:smile: hi)' },
			receiver,
			sender,
			subscription,
			room,
			emailAddress: 'first@x.com',
			hasMentionToUser: true,
		});
		expect(
			scheduleItem.calledOnceWithExactly({
				user: receiver,
				uid: 'receiver-id',
				rid: 'room-id',
				mid: 'message-id',
				items: [{ type: 'email', data: { email: true } }],
			}),
		).to.equal(true);
	});

	it('should convert emoji in the first attachment only and keep the rest', async () => {
		shouldNotifyEmail.returns(true);
		message.attachments = [
			{ title: 'first', description: ':a:', text: ':b:' },
			{ title: 'second', description: ':c:', text: ':d:' },
		];

		await sendNotification(params);

		expect(getEmailData.firstCall.args[0].message.attachments).to.deep.equal([
			{ title: 'first', description: 'unicode(:a:)', text: 'unicode(:b:)' },
			{ title: 'second', description: ':c:', text: ':d:' },
		]);
	});

	it('should drop non-string description and text of the first attachment', async () => {
		shouldNotifyEmail.returns(true);
		message.attachments = [{ title: 'first' }];

		await sendNotification(params);

		expect(getEmailData.firstCall.args[0].message.attachments).to.deep.equal([{ title: 'first', description: undefined, text: undefined }]);
	});

	it('should keep an empty attachments list and an empty msg as they are', async () => {
		shouldNotifyEmail.returns(true);
		message.msg = '';
		message.attachments = [];

		await sendNotification(params);

		expect(getEmailData.firstCall.args[0].message).to.deep.equal(message);
		expect(shortnameToUnicode.called).to.equal(false);
	});

	it('should not schedule an email when no address is verified', async () => {
		shouldNotifyEmail.returns(true);
		subscription.receiver = [{ ...receiver, emails: [{ address: 'unverified@x.com', verified: false }] }];

		await sendNotification(params);

		expect(getEmailData.called).to.equal(false);
		expect(scheduleItem.called).to.equal(false);
	});

	it('should schedule push before email in a single queue entry', async () => {
		shouldNotifyMobile.returns(true);
		shouldNotifyEmail.returns(true);

		await sendNotification(params);

		expect(scheduleItem.calledOnce).to.equal(true);
		expect(scheduleItem.firstCall.args[0].items).to.deep.equal([
			{ type: 'push', data: { push: true } },
			{ type: 'email', data: { email: true } },
		]);
	});

	it('requires a separate room opt-in for each channel above the limit', async () => {
		Object.assign(subscription, {
			desktopNotifications: 'all',
			desktopPrefOrigin: 'user',
			mobilePushNotifications: 'all',
			mobilePrefOrigin: 'subscription',
			emailNotifications: 'all',
			emailPrefOrigin: 'user',
		});
		shouldNotifyDesktop.returns(true);
		shouldNotifyMobile.returns(true);
		shouldNotifyEmail.returns(true);

		await sendNotification({ ...params, disableAllMessageNotifications: true });

		expect(notifyDesktopUser.called).to.equal(false);
		expect(getEmailData.called).to.equal(false);
		expect(getPushData.calledOnce).to.equal(true);
	});

	it('still allows direct mentions with account preferences above the limit', async () => {
		subscription.desktopPrefOrigin = 'user';
		shouldNotifyDesktop.returns(true);

		await sendNotification({ ...params, disableAllMessageNotifications: true, mentionIds: ['receiver-id'] });

		expect(notifyDesktopUser.calledOnce).to.equal(true);
	});

	describe('sendMessageNotifications recipient query', () => {
		beforeEach(() => {
			settingsValues.Notifications_Max_Room_Members = 100;
			settingsValues.Push_enable = true;
			settingsValues.UI_Use_Real_Name = false;
			settingsValues.Accounts_Default_User_Preferences_desktopNotifications = 'mentions';
			settingsValues.Accounts_Default_User_Preferences_pushNotifications = 'mentions';
			settingsValues.Accounts_Default_User_Preferences_emailNotificationMode = 'mentions';
			getMsgSender.reset();
			getMsgSender.resolves(sender);
			getMentions.reset();
			callbacksRun.reset();
			callbacksRun.callsFake((_name: string, text: string) => text);
			usersCountRoomMembers.reset();
			usersCountRoomMembers.resolves(10);
			findNotificationRecipients.reset();
			findNotificationRecipients.resolves([]);
		});

		const recipients = async (overrides: { toAll?: boolean; toHere?: boolean; mentionIds?: string[]; roomType?: string } = {}) => {
			getMentions.resolves({
				toAll: overrides.toAll ?? false,
				toHere: overrides.toHere ?? false,
				mentionIds: overrides.mentionIds ? [...overrides.mentionIds] : [],
			});
			await sendMessageNotifications(message, { ...room, t: overrides.roomType ?? 'c' });
			expect(findNotificationRecipients.calledOnce).to.equal(true);
			return createPredicateFromFilter(findNotificationRecipients.firstCall.args[0]);
		};

		const mobileOnly = { rid: 'room-id', u: { _id: 'receiver-id' }, desktopNotifications: 'nothing', emailNotifications: 'nothing' };
		const muted = { ...mobileOnly, mobilePushNotifications: 'nothing' };

		it('excludes banned subscriptions from every notification channel', async () => {
			const matches = await recipients({ roomType: 'p' });

			for (const field of ['mobilePushNotifications', 'desktopNotifications', 'emailNotifications'] as const) {
				const subscriber = { ...muted, [field]: 'all' };
				expect(matches(subscriber), field).to.equal(true);
				expect(matches({ ...subscriber, status: 'BANNED' }), field).to.equal(false);
			}
		});

		it('skips mobile-only recipients when push is disabled', async () => {
			settingsValues.Push_enable = false;
			settingsValues.Accounts_Default_User_Preferences_pushNotifications = 'all';
			const matches = await recipients();

			expect(matches({ ...muted, mobilePushNotifications: 'all' })).to.equal(false);
			expect(matches(mobileOnly)).to.equal(false);
			expect(matches({ ...muted, desktopNotifications: 'all' })).to.equal(true);
		});

		it('only expands direct mentions above the limit, even alongside @all', async () => {
			usersCountRoomMembers.resolves(101);
			const matches = await recipients({ toAll: true, mentionIds: ['receiver-id'] });

			for (const field of ['mobilePushNotifications', 'desktopNotifications', 'emailNotifications'] as const) {
				const sub = { ...muted, [field]: 'mentions' };
				expect(matches(sub), field).to.equal(true);
				expect(matches({ ...sub, u: { _id: 'other-id' } }), field).to.equal(false);
				const inherited: Partial<typeof muted> = { ...sub };
				delete inherited[field];
				expect(matches(inherited), field).to.equal(true);
				expect(matches({ ...inherited, u: { _id: 'other-id' } }), field).to.equal(false);
			}
			expect(matches(muted)).to.equal(false);
			expect(matches({ ...muted, mobilePushNotifications: 'all', mobilePrefOrigin: 'user' })).to.equal(true);
		});

		it('keeps @all limited to room opt-ins above the limit', async () => {
			usersCountRoomMembers.resolves(101);
			settingsValues.Accounts_Default_User_Preferences_pushNotifications = 'all';
			const matches = await recipients({ toAll: true });

			expect(matches({ ...muted, mobilePushNotifications: 'mentions' })).to.equal(false);
			expect(matches({ rid: 'room-id', u: muted.u })).to.equal(false);
			expect(matches({ ...muted, mobilePushNotifications: 'all', mobilePrefOrigin: 'user' })).to.equal(false);
			expect(matches({ ...muted, mobilePushNotifications: 'all', mobilePrefOrigin: 'subscription' })).to.equal(true);
		});

		it('does not infer an opt-in from a missing workspace setting', async () => {
			delete settingsValues.Accounts_Default_User_Preferences_pushNotifications;
			const matches = await recipients({ toAll: true });

			expect(matches(mobileOnly)).to.equal(false);
		});

		it('selects mobile-only subscribers at the room limit', async () => {
			usersCountRoomMembers.resolves(100);
			const matches = await recipients();

			expect(matches({ ...mobileOnly, mobilePushNotifications: 'all' })).to.equal(true);
			expect(matches(mobileOnly)).to.equal(false);
		});

		it('uses the workspace push default when the mobile preference is unset', async () => {
			settingsValues.Accounts_Default_User_Preferences_pushNotifications = 'all';
			const matches = await recipients();

			expect(matches(mobileOnly)).to.equal(true);
			expect(matches(muted)).to.equal(false);
		});

		it('selects just the mentioned subscriber for a direct mention', async () => {
			const matchesDirect = await recipients({ mentionIds: ['receiver-id'] });
			const subscriber = { ...mobileOnly, mobilePushNotifications: 'mentions' };

			expect(matchesDirect(subscriber)).to.equal(true);
			expect(matchesDirect({ ...subscriber, u: { _id: 'other-id' } })).to.equal(false);
			expect(matchesDirect(muted)).to.equal(false);
		});

		it('selects mobile mentions for @all when the room limit is disabled', async () => {
			settingsValues.Notifications_Max_Room_Members = 0;
			usersCountRoomMembers.resolves(10000);
			const matches = await recipients({ toAll: true });

			expect(matches({ ...mobileOnly, mobilePushNotifications: 'mentions' })).to.equal(true);
			expect(matches(muted)).to.equal(false);
		});

		it('selects only desktop mentions for @here', async () => {
			const matches = await recipients({ toHere: true });

			expect(matches({ ...muted, desktopNotifications: 'mentions' })).to.equal(true);
			expect(matches({ ...mobileOnly, mobilePushNotifications: 'mentions' })).to.equal(false);
			expect(matches(muted)).to.equal(false);
		});

		it('should not match unset preferences on @all when all workspace defaults are set to nothing', async () => {
			settingsValues.Accounts_Default_User_Preferences_desktopNotifications = 'nothing';
			settingsValues.Accounts_Default_User_Preferences_pushNotifications = 'nothing';
			settingsValues.Accounts_Default_User_Preferences_emailNotificationMode = 'nothing';

			const matches = await recipients({ toAll: true });

			expect(matches({ rid: 'room-id', u: { _id: 'default-user' } })).to.equal(false);
		});
	});
});
