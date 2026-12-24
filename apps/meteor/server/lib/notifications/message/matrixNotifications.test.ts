import { after, before, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import type * as Notifications from '.';
import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../../tests/mocks/data';
import type Push from '../push-config/lib/PushNotification';
import type * as Desktop from './desktop';
import type * as Email from './email';
import type * as Mobile from './mobile';

const native = createFakeMessage({ t: 'e2e', msg: '', content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native-body' } });
const matrix = createFakeMessage({
	t: 'e2e',
	msg: '',
	content: { algorithm: 'm.megolm.v1.aes-sha2', ciphertext: 'private-body', session_id: 'private-session' },
});
const room = createFakeRoom({ t: 'd', ro: false, muted: [] });
const receiver = createFakeUser({ username: 'alice', language: 'en' });
const send = sinon.spy();
const broadcast = sinon.spy();
let push: typeof Push;
let mobile: typeof Mobile;
let desktop: typeof Desktop;
let email: typeof Email;
let notifications: typeof Notifications;

describe('Matrix notification boundaries', () => {
	before(async () => {
		mockModel('Subscriptions', { getBadgeCount: async () => 1 });
		mockModel('Users', { findOneById: async () => native.u });
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast } } });
		const settings: Record<string, unknown> = {
			Push_show_message: true,
			Email_notification_show_message: true,
			Direct_Reply_Enable: true,
			Direct_Reply_ReplyTo: 'reply@example.test',
			Direct_Reply_Separator: '+',
			Add_Sender_To_ReplyTo: true,
		};
		mock.module('../../../settings', { exports: { settings: { get: (name: string) => settings[name], watch: sinon.stub() } } });
		mock.module('../../callbacks', { exports: { callbacks: { run: async (_name: string, value: string) => value } } });
		mock.module('../../i18n', { exports: { i18n: { t: (key: string) => key } } });
		mock.module('../../metrics', {
			exports: { metrics: { notificationsSent: { inc: sinon.stub() }, notificationsSentTotal: { inc: sinon.stub() } } },
		});
		mock.module('../../utils/getURL', { exports: { getWorkspaceURL: () => 'https://rc.test', getURL: (path: string) => path } });
		mock.module('../../rooms/roomCoordinator', {
			exports: {
				roomCoordinator: {
					getRoomDirectives: () => ({
						isGroupChat: () => false,
						getNotificationDetails: (_room: unknown, _user: unknown, text: string) => ({ text }),
					}),
					getRoomName: () => 'DM',
					getRouteLink: () => '/direct/room',
				},
			},
		});
		mock.module('../../media/assets', { exports: { RocketChatAssets: { getURL: () => 'icon' } } });
		mock.module('../push', { exports: { Push: { send } } });
		mock.module('../email/api', {
			exports: { replace: () => 'subject', getTemplate: (_key: string, cb: (v: string) => void) => cb('reply below') },
		});
		// Isolate the transport and settings before the notification modules initialize.
		({ default: push } = await import('../push-config/lib/PushNotification'));
		mobile = await import('./mobile');
		desktop = await import('./desktop');
		email = await import('./email');
		notifications = await import('.');
	});
	after(() => mock.restoreAll());

	it('localizes a bodyless Matrix event without passing the envelope to desktop listeners', async () => {
		const notificationMessage = await notifications.parseMessageTextPerUser('', matrix, receiver);
		expect(notificationMessage).to.equal('Encrypted_message');
		for (const message of [matrix, native]) {
			await desktop.notifyDesktopUser({ userId: receiver._id, user: message.u, message, room, notificationMessage });
		}
		expect(broadcast.firstCall.args[2].text).to.equal('Encrypted_message');
		expect(broadcast.firstCall.args[2].payload.message).to.deep.equal({ msg: '' });
		expect(broadcast.secondCall.args[2].payload.message.content).to.deep.equal(native.content);
	});

	it('sends a generic, non-replyable push and preserves native encrypted push', async () => {
		for (const message of [matrix, native]) {
			const data = await mobile.getPushData({ room, message, userId: receiver._id, receiver, notificationMessage: 'Encrypted_message' });
			await push.send({ ...data, rid: room._id, uid: receiver._id, mid: message._id });
		}
		const [notice] = send.firstCall.args;
		expect(JSON.stringify(notice)).not.to.include('private-');
		expect(notice.text).to.equal('Encrypted_message');
		expect(notice.apn.category).to.equal('MESSAGE_NOREPLY');
		expect(send.secondCall.args[0].payload.content).to.deep.equal(native.content);
		expect(send.secondCall.args[0].apn.category).to.equal('MESSAGE');
	});

	it('omits Matrix content in both parts of the push.get response', async () => {
		const result = await push.getNotificationForMessageId({ receiver, message: matrix, room });
		expect(JSON.stringify(result)).not.to.include('private-');
		expect(result.message._id).to.equal(matrix._id);
		expect(result.notification.text).to.equal('Encrypted_message');
		const control = await push.getNotificationForMessageId({ receiver, message: native, room });
		expect(control.message.content).to.deep.equal(native.content);
	});

	it('does not invite a plaintext email reply to a Matrix message', async () => {
		const options = {
			receiver,
			sender: { _id: 'sender', emails: [{ address: 'sender@example.test', verified: true }] },
			room,
			subscription: { rid: room._id },
			emailAddress: 'alice@example.test',
			hasMentionToUser: false,
		};
		const notice = await email.getEmailData({ ...options, message: matrix });
		expect(notice.html).to.equal('Encrypted_message_preview_unavailable');
		expect(notice.headers).not.to.have.property('Reply-To');
		const control = await email.getEmailData({ ...options, message: native });
		expect(control.headers['Reply-To']).to.equal(`reply+${native._id}@example.test`);
	});
});
