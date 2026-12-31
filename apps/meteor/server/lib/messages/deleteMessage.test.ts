import { after, before, beforeEach, describe, it, mock } from 'node:test';

import * as coreServices from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const models = {
	Messages: {
		findOneById: sinon.stub(),
		decreaseReplyCountById: sinon.stub(),
		unsetThreadByIdIfEmpty: sinon.stub(),
		cloneAndSaveAsHistoryById: sinon.stub(),
		setHiddenById: sinon.stub(),
		removeById: sinon.stub(),
		setAsDeletedByIdAndUser: sinon.stub(),
		getLastVisibleUserMessageSentByRoomId: sinon.stub(),
	},
	Rooms: {
		findOneById: sinon.stub(),
		resetLastMessageById: sinon.stub(),
		decreaseMessageCountById: sinon.stub(),
	},
	Subscriptions: { removeUnreadThreadsByRoomId: sinon.stub() },
	ReadReceipts: { removeByMessageId: sinon.stub() },
	ReadReceiptsArchive: { removeByMessageId: sinon.stub() },
};

const notifyOnMessageChange = sinon.stub();

let deleteMessage: typeof import('./deleteMessage').deleteMessage;

describe('deleteMessage', () => {
	const user = createFakeUser();
	const room = createFakeRoom();
	const reply = createFakeMessage({ rid: room._id, tmid: 'parentId' });

	before(async () => {
		mock.module('@rocket.chat/apps', { exports: { AppEvents: {}, Apps: {} } });
		mock.module('@rocket.chat/core-services', {
			exports: { ...coreServices, api: { broadcast: sinon.stub() }, Message: { beforeDelete: sinon.stub() } },
		});
		mock.module('../../settings', { exports: { settings: { get: sinon.stub().returns(false) } } });
		mock.module('../authorization/canDeleteMessage', { exports: { canDeleteMessageAsync: sinon.stub() } });
		mock.module('../callbacks', { exports: { callbacks: { run: sinon.stub() } } });
		mock.module('../media/file-upload', { exports: { FileUpload: {} } });
		mock.module('../notifyListener', {
			exports: {
				notifyOnRoomChangedById: sinon.stub(),
				notifyOnMessageChange,
				notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
			},
		});
		mockModel('Messages', models.Messages);
		mockModel('Rooms', models.Rooms);
		mockModel('Subscriptions', models.Subscriptions);
		mockModel('ReadReceipts', models.ReadReceipts);
		mockModel('ReadReceiptsArchive', models.ReadReceiptsArchive);

		({ deleteMessage } = await import('./deleteMessage'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		Object.values(models).forEach((model) => Object.values(model).forEach((stub: sinon.SinonStub) => stub.reset()));
		notifyOnMessageChange.reset();

		models.Messages.findOneById.resolves(reply);
		models.Rooms.findOneById.resolves(room);
		models.Subscriptions.removeUnreadThreadsByRoomId.resolves({ modifiedCount: 0 });
	});

	describe('when deleting a thread reply', () => {
		it('should unset the thread fields on the parent message when its last reply is deleted', async () => {
			models.Messages.decreaseReplyCountById.resolves({ _id: 'parentId', tcount: 0 });

			await deleteMessage(reply, user);

			sinon.assert.calledOnceWithExactly(models.Messages.decreaseReplyCountById, 'parentId', -1);
			sinon.assert.calledOnceWithExactly(models.Messages.unsetThreadByIdIfEmpty, 'parentId');
			sinon.assert.calledWith(notifyOnMessageChange, { id: 'parentId' });
		});

		it('should keep the thread on the parent message while it still has replies', async () => {
			models.Messages.decreaseReplyCountById.resolves({ _id: 'parentId', tcount: 1 });

			await deleteMessage(reply, user);

			sinon.assert.calledOnceWithExactly(models.Messages.decreaseReplyCountById, 'parentId', -1);
			sinon.assert.notCalled(models.Messages.unsetThreadByIdIfEmpty);
			sinon.assert.neverCalledWith(notifyOnMessageChange, { id: 'parentId' });
		});

		[
			{ description: 'shown as deleted', deleted: { t: 'rm' as const } },
			{ description: 'hidden for the history', deleted: { _hidden: true } },
		].forEach(({ description, deleted }) => {
			it(`should not count a reply already ${description} again`, async () => {
				models.Messages.findOneById.resolves({ ...reply, ...deleted });

				await deleteMessage(reply, user);

				sinon.assert.notCalled(models.Messages.decreaseReplyCountById);
				sinon.assert.notCalled(models.Messages.unsetThreadByIdIfEmpty);
			});
		});
	});

	it('should not touch any thread when deleting a message outside of a thread', async () => {
		const message = createFakeMessage({ rid: room._id, tmid: undefined });
		models.Messages.findOneById.resolves(message);

		await deleteMessage(message, user);

		expect(models.Messages.removeById.calledOnceWith(message._id)).to.be.true;
		sinon.assert.notCalled(models.Messages.decreaseReplyCountById);
		sinon.assert.notCalled(models.Messages.unsetThreadByIdIfEmpty);
	});
});
