import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IRoom } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

const broadcastStub = sinon.stub();
const getNotificationDetailsStub = sinon.stub();

const room = { _id: 'room1', t: 'c', name: 'general' } as IRoom;
const sender = { _id: 'bob', username: 'bob', name: 'Bob' };
const message = { _id: 'msg1', rid: 'room1', msg: 'hi', u: sender } as IMessage;

let notifyDesktopUser: typeof import('./desktop').notifyDesktopUser;

describe('notifyDesktopUser', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast: broadcastStub } } });
		mock.module('../../rooms/roomCoordinator', {
			exports: { roomCoordinator: { getRoomDirectives: () => ({ getNotificationDetails: getNotificationDetailsStub }) } },
		});
		mock.module('../../metrics', {
			exports: { metrics: { notificationsSent: { inc: sinon.stub() }, notificationsSentTotal: { inc: sinon.stub() } } },
		});
		mock.module('../../../settings', { exports: { settings: { get: sinon.stub() } } });
		({ notifyDesktopUser } = await import('./desktop'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		broadcastStub.reset();
		getNotificationDetailsStub.reset();
		getNotificationDetailsStub.callsFake(async (_room, user, notificationMessage) => ({
			title: '#general',
			text: `${user.name}: ${notificationMessage}`,
			name: 'general',
		}));
	});

	it("shows the room type's text, which names the sender", async () => {
		await notifyDesktopUser({ userId: 'alice', user: sender, message, room, notificationMessage: 'hi' });

		const [event, userId, notification] = broadcastStub.firstCall.args;
		expect(event).to.equal('notify.desktop');
		expect(userId).to.equal('alice');
		expect(notification).to.include({ title: '#general', text: 'Bob: hi' });
	});

	it('shows the notification message as is when it already names the sender', async () => {
		await notifyDesktopUser({
			userId: 'alice',
			user: sender,
			message,
			room,
			notificationMessage: 'Bob reacted with 👍 to your message: hi',
			notificationMessageNamesSender: true,
		});

		expect(broadcastStub.firstCall.args[2]).to.include({ title: '#general', text: 'Bob reacted with 👍 to your message: hi' });
	});
});
