import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom } from '../../../tests/mocks/data';

const modelsMock = { Messages: { findOneById: sinon.stub() } };
const getMentionsMock = sinon.stub();
const replyMock = sinon.stub();
const callbacksRunAsyncMock = sinon.stub();
const setRoomAlertForThreadNonFollowersMock = sinon.stub();
const settingsValues = new Map<string, unknown>();
const systemLoggerErrorMock = sinon.stub();
const sendMessageNotificationsMock = sinon.stub();

let processThreads: typeof import('./processThreads').processThreads;

describe('processThreads', () => {
	before(async () => {
		mock.module('./notifyUsersOnMessage', {
			exports: {
				updateThreadUsersSubscriptions: sinon.stub(),
				getMentions: getMentionsMock,
				setRoomAlertForThreadNonFollowers: setRoomAlertForThreadNonFollowersMock,
			},
		});
		mock.module('./sendNotificationsOnMessage', { exports: { sendMessageNotifications: sendMessageNotificationsMock } });
		mock.module('../../lib/logger/system', { exports: { SystemLogger: { error: systemLoggerErrorMock } } });
		mock.module('../../lib/callbacks', {
			exports: {
				callbacks: { runAsync: callbacksRunAsyncMock, add: sinon.stub(), remove: sinon.stub(), priority: { LOW: 'low' } },
			},
		});
		mock.module('../../lib/messaging/threads/functions', { exports: { reply: replyMock } });
		mock.module('../../lib/notifyListener', { exports: { notifyOnMessageChange: sinon.stub() } });
		mock.module('../../settings', {
			exports: { settings: { watch: sinon.stub(), get: (key: string) => settingsValues.get(key) } },
		});
		({ processThreads } = await import('./processThreads'));
	});

	after(() => mock.restoreAll());

	const room = createFakeRoom();
	const parentMessage = createFakeMessage({ rid: room._id, tcount: 1, replies: [] });
	const author = { _id: 'authorId', username: 'author' };

	const threadReply = (overrides: Record<string, unknown> = {}) =>
		createFakeMessage({ rid: room._id, tmid: parentMessage._id, u: author, ...overrides });

	before(() => {
		mockModel('Messages', modelsMock.Messages);
	});

	beforeEach(() => {
		callbacksRunAsyncMock.reset();
		replyMock.reset();
		modelsMock.Messages.findOneById.reset();
		modelsMock.Messages.findOneById.resolves(parentMessage);
		getMentionsMock.reset();
		getMentionsMock.resolves({ mentionIds: [] });
		setRoomAlertForThreadNonFollowersMock.reset();
		setRoomAlertForThreadNonFollowersMock.resolves();
		systemLoggerErrorMock.reset();
		sendMessageNotificationsMock.reset();
		settingsValues.clear();
	});

	it('should mark the thread as read for the author of the reply', async () => {
		await processThreads(threadReply(), room);

		expect(callbacksRunAsyncMock.calledWith('afterReadMessages', room, { uid: author._id, tmid: parentMessage._id })).to.be.true;
	});

	it('should mark the thread as read only after the thread metadata is updated', async () => {
		await processThreads(threadReply(), room);

		expect(replyMock.calledBefore(callbacksRunAsyncMock)).to.be.true;
	});

	it('should not mark anything as read when the message is not a thread reply', async () => {
		await processThreads(createFakeMessage({ rid: room._id, u: author }), room);

		expect(callbacksRunAsyncMock.called).to.be.false;
	});

	it('should not mark anything as read when the message was edited', async () => {
		await processThreads(threadReply({ editedAt: new Date(), editedBy: author }), room);

		expect(callbacksRunAsyncMock.called).to.be.false;
	});

	describe('highlighting the room for members who do not follow the thread', () => {
		beforeEach(() => {
			settingsValues.set('Threads_Mark_Room_Unread_For_Non_Followers', true);
		});

		it('should highlight the room for everyone but the thread followers when the setting is enabled', async () => {
			modelsMock.Messages.findOneById.resolves({ ...parentMessage, replies: ['followerId'] });
			getMentionsMock.resolves({ mentionIds: ['mentionedId'] });

			await processThreads(threadReply(), room);

			expect(setRoomAlertForThreadNonFollowersMock.calledOnce).to.be.true;
			const [message, followers] = setRoomAlertForThreadNonFollowersMock.firstCall.args;
			expect(message.tmid).to.equal(parentMessage._id);
			expect(followers).to.have.members(['followerId', 'mentionedId']);
		});

		it('should not highlight the room when the setting is disabled', async () => {
			settingsValues.set('Threads_Mark_Room_Unread_For_Non_Followers', false);

			await processThreads(threadReply(), room);

			expect(setRoomAlertForThreadNonFollowersMock.called).to.be.false;
		});

		it('should leave a reply also sent to the room to the room unread rules', async () => {
			await processThreads(threadReply({ tshow: true }), room);

			expect(setRoomAlertForThreadNonFollowersMock.called).to.be.false;
		});

		it('should still process the reply when highlighting the room fails', async () => {
			setRoomAlertForThreadNonFollowersMock.rejects(new Error('write failed'));

			await processThreads(threadReply(), room);

			expect(replyMock.calledOnce).to.be.true;
			expect(callbacksRunAsyncMock.calledWith('afterReadMessages')).to.be.true;
			expect(sendMessageNotificationsMock.calledOnce).to.be.true;
			expect(systemLoggerErrorMock.calledOnce).to.be.true;
		});

		it('should not highlight the room again when a reply is edited', async () => {
			await processThreads(threadReply({ editedAt: new Date(), editedBy: author }), room);

			expect(setRoomAlertForThreadNonFollowersMock.called).to.be.false;
		});
	});
});
