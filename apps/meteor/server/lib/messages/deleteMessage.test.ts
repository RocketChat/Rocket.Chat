import { before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IMessage, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsValues: Record<string, unknown> = {};

const modelsMock = {
	Messages: {
		findOneById: sinon.stub(),
		decreaseReplyCountById: sinon.stub(),
		findOneVisibleReplyByThreadIdExceptId: sinon.stub(),
		removeById: sinon.stub(),
		setHiddenById: sinon.stub(),
		cloneAndSaveAsHistoryById: sinon.stub(),
		setAsDeletedByIdAndUser: sinon.stub(),
	},
	Rooms: {
		findOneById: sinon.stub(),
		decreaseMessageCountById: sinon.stub(),
	},
	Subscriptions: {
		removeUnreadThreadsByRoomId: sinon.stub(),
	},
	ReadReceipts: { removeByMessageId: sinon.stub() },
	ReadReceiptsArchive: { removeByMessageId: sinon.stub() },
};

const notifyOnSubscriptionChangedByRoomIdAndUserIds = sinon.stub();
const notifyOnMessageChange = sinon.stub();

let deleteMessage: typeof import('./deleteMessage').deleteMessage;

before(async () => {
	mock.module('@rocket.chat/apps', { exports: { Apps: { self: undefined }, AppEvents: {} } });
	mock.module('@rocket.chat/core-services', {
		exports: { api: { broadcast: sinon.stub() }, Message: { beforeDelete: sinon.stub() }, ClientSafeError },
	});
	mock.module('../../settings', { exports: { settings: { get: (key: string) => settingsValues[key] } } });
	mock.module('../authorization/canDeleteMessage', { exports: { canDeleteMessageAsync: sinon.stub() } });
	mock.module('../callbacks', { exports: { callbacks: { run: sinon.stub() } } });
	mock.module('../media/file-upload', { exports: { FileUpload: { getStore: sinon.stub() } } });
	mock.module('../notifyListener', {
		exports: {
			notifyOnRoomChangedById: sinon.stub(),
			notifyOnMessageChange,
			notifyOnSubscriptionChangedByRoomIdAndUserIds,
		},
	});
	({ deleteMessage } = await import('./deleteMessage'));
});

const room = { _id: 'room-id' };
const user = { _id: 'deleter-id', username: 'deleter', name: 'Deleter' } as IUser;
const reply = { _id: 'reply-id', rid: room._id, tmid: 'parent-id', msg: 'reply', u: { _id: user._id } } as IMessage;

describe('deleteMessage', () => {
	before(() => {
		mockModel('Messages', modelsMock.Messages);
		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('ReadReceipts', modelsMock.ReadReceipts);
		mockModel('ReadReceiptsArchive', modelsMock.ReadReceiptsArchive);
	});

	beforeEach(() => {
		Object.assign(settingsValues, { Message_KeepHistory: false, Message_ShowDeletedStatus: false, Store_Last_Message: false });
		[
			...Object.values(modelsMock).flatMap((model) => Object.values(model)),
			notifyOnSubscriptionChangedByRoomIdAndUserIds,
			notifyOnMessageChange,
		].forEach((stub) => stub.reset());
		modelsMock.Rooms.findOneById.resolves(room);
		modelsMock.Subscriptions.removeUnreadThreadsByRoomId.resolves({ modifiedCount: 1 });
	});

	describe('when the message is a thread reply', () => {
		beforeEach(() => {
			modelsMock.Messages.findOneById.resolves(reply);
		});

		it('should keep the thread unread for everyone while replies remain', async () => {
			modelsMock.Messages.decreaseReplyCountById.resolves({ _id: 'parent-id', tcount: 2, replies: ['follower-id'] });
			modelsMock.Messages.findOneVisibleReplyByThreadIdExceptId.resolves({ _id: 'other-reply-id' });

			await deleteMessage(reply, user);

			expect(modelsMock.Messages.decreaseReplyCountById.calledOnceWith('parent-id', -1)).to.be.true;
			expect(modelsMock.Messages.findOneVisibleReplyByThreadIdExceptId.calledOnceWith('parent-id', reply._id)).to.be.true;
			expect(modelsMock.Subscriptions.removeUnreadThreadsByRoomId.called).to.be.false;
			expect(notifyOnSubscriptionChangedByRoomIdAndUserIds.called).to.be.false;
		});

		it('should clear the thread unread state when the reply count is positive but no other visible reply is left', async () => {
			modelsMock.Messages.decreaseReplyCountById.resolves({ _id: 'parent-id', tcount: 1, replies: ['follower-id'] });
			modelsMock.Messages.findOneVisibleReplyByThreadIdExceptId.resolves(null);

			await deleteMessage(reply, user);

			expect(modelsMock.Subscriptions.removeUnreadThreadsByRoomId.calledOnceWith(room._id, ['parent-id'])).to.be.true;
			expect(notifyOnSubscriptionChangedByRoomIdAndUserIds.calledOnce).to.be.true;
		});

		it('should clear the thread unread state once the last reply is deleted', async () => {
			modelsMock.Messages.decreaseReplyCountById.resolves({ _id: 'parent-id', tcount: 0, replies: ['follower-id'] });

			await deleteMessage(reply, user);

			expect(modelsMock.Messages.findOneVisibleReplyByThreadIdExceptId.called).to.be.false;
			expect(modelsMock.Subscriptions.removeUnreadThreadsByRoomId.calledOnceWith(room._id, ['parent-id'])).to.be.true;
			expect(notifyOnSubscriptionChangedByRoomIdAndUserIds.calledOnce).to.be.true;
		});

		it('should clear the thread unread state when the parent message no longer exists', async () => {
			modelsMock.Messages.decreaseReplyCountById.resolves(null);

			await deleteMessage(reply, user);

			expect(modelsMock.Subscriptions.removeUnreadThreadsByRoomId.calledOnceWith(room._id, ['parent-id'])).to.be.true;
		});

		(
			[
				['removed', {}, 'removeById'],
				['hidden', { Message_KeepHistory: true }, 'setHiddenById'],
				['left as a placeholder', { Message_ShowDeletedStatus: true }, 'setAsDeletedByIdAndUser'],
			] as const
		).forEach(([outcome, settings, hidesReply]) => {
			it(`should look for the remaining replies only after the reply is ${outcome}`, async () => {
				Object.assign(settingsValues, settings);
				modelsMock.Messages.decreaseReplyCountById.resolves({ _id: 'parent-id', tcount: 1, replies: ['follower-id'] });

				await deleteMessage(reply, user);

				expect(modelsMock.Messages[hidesReply].calledOnce).to.be.true;
				expect(modelsMock.Messages.decreaseReplyCountById.calledAfter(modelsMock.Messages[hidesReply])).to.be.true;
				expect(modelsMock.Messages.findOneVisibleReplyByThreadIdExceptId.calledAfter(modelsMock.Messages[hidesReply])).to.be.true;
			});
		});
	});

	describe('when the message is not a thread reply', () => {
		it('should not touch any thread unread state', async () => {
			const message = { _id: 'message-id', rid: room._id, msg: 'hello', u: { _id: user._id } } as IMessage;
			modelsMock.Messages.findOneById.resolves(message);

			await deleteMessage(message, user);

			expect(modelsMock.Messages.decreaseReplyCountById.called).to.be.false;
			expect(modelsMock.Subscriptions.removeUnreadThreadsByRoomId.called).to.be.false;
		});
	});
});
