import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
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

const usersFindOneById = sinon.stub();
const pushTokenFindFirstByUserId = sinon.stub();
const systemLoggerError = sinon.stub();

let sendNotification: any;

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
		mock.module('./notifyUsersOnMessage', { exports: { getMentions: sinon.stub() } });
		mock.module('../../../lib/emoji-native/shortnameToUnicode', { exports: { shortnameToUnicode } });
		mock.module('../../lib/authorization/hasPermission', { exports: { hasPermissionAsync } });
		mock.module('../../lib/callbacks', { exports: { callbacks: {} } });
		mock.module('../../lib/logger/system', { exports: { SystemLogger: { error: systemLoggerError } } });
		mock.module('../../lib/notifications/message', {
			exports: { parseMessageTextPerUser, replaceMentionedUsernamesWithFullNames: sinon.stub() },
		});
		mock.module('../../lib/notifications/message/desktop', { exports: { notifyDesktopUser, shouldNotifyDesktop } });
		mock.module('../../lib/notifications/message/email', { exports: { getEmailData, shouldNotifyEmail } });
		mock.module('../../lib/notifications/message/messageContainsHighlight', { exports: { messageContainsHighlight } });
		mock.module('../../lib/notifications/message/mobile', { exports: { getPushData, shouldNotifyMobile } });
		mock.module('../../lib/notifications/queue/NotificationQueue', { exports: { Notification: { scheduleItem } } });
		mock.module('../../lib/rooms/roomCoordinator', { exports: { roomCoordinator: {} } });
		mock.module('../../settings', { exports: { settings: { get: (key: string) => settingsValues[key], watch: sinon.stub() } } });
		({ sendNotification } = await import('./sendNotificationsOnMessage'));
	});

	after(() => mock.restoreAll());

	let subscription: any;
	let message: any;
	let params: any;

	before(() => {
		mockModel('Users', { findOneById: usersFindOneById });
		mockModel('PushToken', { findFirstByUserId: pushTokenFindFirstByUserId });
	});

	beforeEach(() => {
		settingsValues.Troubleshoot_Disable_Notifications = false;
		settingsValues.Offline_Message_Delay_After_Push = 0;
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
		pushTokenFindFirstByUserId.reset();
		pushTokenFindFirstByUserId.resolves({ _id: 'token-id' });
		systemLoggerError.reset();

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

	describe('when the email waits for the push notification', () => {
		const now = new Date('2026-01-01T00:00:00.000Z');
		const minutesFromNow = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
		const pushItem = { type: 'push', data: { push: true } };
		const emailItem = { type: 'email', data: { email: true } };
		const recipient = { user: receiver, uid: 'receiver-id', rid: 'room-id', mid: 'message-id' };

		let clock: sinon.SinonFakeTimers;

		beforeEach(() => {
			clock = sinon.useFakeTimers({ now, toFake: ['Date'] });
			settingsValues.Offline_Message_Delay_After_Push = 15;
			shouldNotifyMobile.returns(true);
			shouldNotifyEmail.returns(true);
		});

		afterEach(() => clock.restore());

		it('should queue the email apart, held back by the delay, for a receiver with the mobile app', async () => {
			await sendNotification(params);

			expect(pushTokenFindFirstByUserId.calledOnceWithExactly('receiver-id', { projection: { _id: 1 } })).to.equal(true);
			expect(scheduleItem.calledTwice).to.equal(true);
			expect(scheduleItem.firstCall.args[0]).to.deep.equal({ ...recipient, items: [pushItem] });
			expect(scheduleItem.secondCall.args[0]).to.deep.equal({ ...recipient, items: [emailItem], notBefore: minutesFromNow(15) });
		});

		// The notification queue drops entries after two hours, so a longer wait would lose the email.
		it('should hold the email back for 60 minutes at most', async () => {
			settingsValues.Offline_Message_Delay_After_Push = 500;

			await sendNotification(params);

			expect(scheduleItem.secondCall.args[0].notBefore).to.deep.equal(minutesFromNow(60));
		});

		it('should queue the email with the push for a receiver without the mobile app', async () => {
			pushTokenFindFirstByUserId.resolves(null);

			await sendNotification(params);

			expect(scheduleItem.calledOnceWithExactly({ ...recipient, items: [pushItem, emailItem] })).to.equal(true);
		});

		// Losing the push notification and the email is worse than sending the email early.
		it('should queue the email with the push when the push token lookup fails', async () => {
			pushTokenFindFirstByUserId.rejects(new Error('lookup failed'));

			await sendNotification(params);

			expect(scheduleItem.calledOnceWithExactly({ ...recipient, items: [pushItem, emailItem] })).to.equal(true);
			expect(systemLoggerError.calledOnce).to.equal(true);
		});

		it('should not hold the email back when no push notification is sent', async () => {
			shouldNotifyMobile.returns(false);

			await sendNotification(params);

			expect(pushTokenFindFirstByUserId.called).to.equal(false);
			expect(scheduleItem.calledOnceWithExactly({ ...recipient, items: [emailItem] })).to.equal(true);
		});

		it('should not look for the mobile app when the delay is 0', async () => {
			settingsValues.Offline_Message_Delay_After_Push = 0;

			await sendNotification(params);

			expect(pushTokenFindFirstByUserId.called).to.equal(false);
			expect(scheduleItem.calledOnceWithExactly({ ...recipient, items: [pushItem, emailItem] })).to.equal(true);
		});

		// The setting's description promises that values below 0 behave like 0.
		it('should treat a negative delay as 0', async () => {
			settingsValues.Offline_Message_Delay_After_Push = -5;

			await sendNotification(params);

			expect(pushTokenFindFirstByUserId.called).to.equal(false);
			expect(scheduleItem.calledOnceWithExactly({ ...recipient, items: [pushItem, emailItem] })).to.equal(true);
		});
	});
});
