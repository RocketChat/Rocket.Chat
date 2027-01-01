import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IThreadMessage } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessage, createFakeRoom, createFakeUser } from '../../../tests/mocks/data';

const modelsMock = {
	Messages: {
		findOneById: sinon.stub(),
		decreaseReplyCountById: sinon.stub(),
		removeById: sinon.stub(),
		setHiddenById: sinon.stub(),
		cloneAndSaveAsHistoryById: sinon.stub(),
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

const settingsGetMock = sinon.stub();
const notifyOnMessageChangeMock = sinon.stub();
const stubsToReset = [...Object.values(modelsMock).flatMap((model) => Object.values(model)), settingsGetMock, notifyOnMessageChangeMock];

let deleteMessage: typeof import('./deleteMessage').deleteMessage;

describe('deleteMessage', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', {
			exports: {
				AppEvents: { IPreMessageDeletePrevent: 'IPreMessageDeletePrevent', IPostMessageDeleted: 'IPostMessageDeleted' },
				Apps: { self: undefined },
			},
		});
		mock.module('@rocket.chat/core-services', {
			exports: { api: { broadcast: sinon.stub() }, Message: { beforeDelete: sinon.stub().resolves() }, ClientSafeError: Error },
		});
		mock.module('../../settings', { exports: { settings: { get: settingsGetMock } } });
		mock.module('../authorization/canDeleteMessage', { exports: { canDeleteMessageAsync: sinon.stub().resolves(true) } });
		mock.module('../callbacks', { exports: { callbacks: { run: sinon.stub().resolves() } } });
		mock.module('../media/file-upload', {
			exports: { FileUpload: { getStore: sinon.stub().returns({ deleteById: sinon.stub().resolves() }) } },
		});
		mock.module('../notifyListener', {
			exports: {
				notifyOnMessageChange: notifyOnMessageChangeMock,
				notifyOnRoomChangedById: sinon.stub(),
				notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
			},
		});

		mockModel('Messages', modelsMock.Messages);
		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('ReadReceipts', modelsMock.ReadReceipts);
		mockModel('ReadReceiptsArchive', modelsMock.ReadReceiptsArchive);

		({ deleteMessage } = await import('./deleteMessage'));
	});

	after(() => mock.restoreAll());

	const user = createFakeUser();
	const room = createFakeRoom();
	const parentMessage = createFakeMessage({ rid: room._id, tcount: 3 });

	const threadReply = (overrides: Partial<IThreadMessage> = {}) =>
		createFakeMessage<IThreadMessage>({
			rid: room._id,
			tmid: parentMessage._id,
			u: { _id: user._id, username: user.username ?? 'user', name: user.name },
			...overrides,
		});

	beforeEach(() => {
		for (const stub of stubsToReset) {
			stub.reset();
		}
		settingsGetMock.returns(false);
		modelsMock.Rooms.findOneById.resolves(room);
		modelsMock.Subscriptions.removeUnreadThreadsByRoomId.resolves({ modifiedCount: 0 });
	});

	[
		[3, 2],
		[2, 1],
		[1, 0],
	].forEach(([from, to]) => {
		it(`should notify thread parent message change when reply count decreases from ${from} to ${to}`, async () => {
			const reply = threadReply();
			modelsMock.Messages.findOneById.resolves(reply);
			modelsMock.Messages.decreaseReplyCountById.resolves({ ...parentMessage, tcount: to });

			await deleteMessage(reply, user);

			expect(modelsMock.Messages.decreaseReplyCountById.calledOnceWithExactly(parentMessage._id, -1)).to.be.true;
			expect(notifyOnMessageChangeMock.calledOnceWithExactly({ id: parentMessage._id })).to.be.true;
		});
	});

	it('should not notify thread parent message change when decreaseReplyCountById returns null or undefined', async () => {
		const reply = threadReply();
		modelsMock.Messages.findOneById.resolves(reply);

		for (const result of [null, undefined]) {
			modelsMock.Messages.decreaseReplyCountById.resolves(result);
			await deleteMessage(reply, user);
			expect(notifyOnMessageChangeMock.called).to.be.false;
		}
	});

	[
		{ keepHistory: true, showDeletedStatus: false },
		{ keepHistory: false, showDeletedStatus: true },
		{ keepHistory: true, showDeletedStatus: true },
	].forEach(({ keepHistory, showDeletedStatus }) => {
		it(`should notify thread parent message change with keepHistory=${keepHistory} and showDeletedStatus=${showDeletedStatus}`, async () => {
			const reply = threadReply();
			modelsMock.Messages.findOneById.resolves(reply);
			modelsMock.Messages.decreaseReplyCountById.resolves({ ...parentMessage, tcount: 2 });
			settingsGetMock.callsFake(
				(key: string) => (key === 'Message_KeepHistory' && keepHistory) || (key === 'Message_ShowDeletedStatus' && showDeletedStatus),
			);

			await deleteMessage(reply, user);

			expect(modelsMock.Messages.decreaseReplyCountById.calledOnceWithExactly(parentMessage._id, -1)).to.be.true;
			expect(notifyOnMessageChangeMock.calledTwice).to.be.true;
			expect(notifyOnMessageChangeMock.calledWithExactly({ id: parentMessage._id })).to.be.true;
			expect(notifyOnMessageChangeMock.calledWithExactly({ id: reply._id })).to.be.true;
			expect(modelsMock.Messages.cloneAndSaveAsHistoryById.calledOnce).to.equal(keepHistory && showDeletedStatus);
			expect(modelsMock.Messages.setHiddenById.calledOnce).to.equal(keepHistory && !showDeletedStatus);
			expect(modelsMock.Messages.setAsDeletedByIdAndUser.calledOnce).to.equal(showDeletedStatus);
		});
	});

	it('should not trigger thread-parent update or notification when deleting an ordinary non-thread message', async () => {
		const message = createFakeMessage({
			rid: room._id,
			u: { _id: user._id, username: user.username ?? 'user', name: user.name },
		});
		modelsMock.Messages.findOneById.resolves(message);

		await deleteMessage(message, user);

		expect(modelsMock.Messages.decreaseReplyCountById.called).to.be.false;
		expect(modelsMock.Subscriptions.removeUnreadThreadsByRoomId.called).to.be.false;
		expect(notifyOnMessageChangeMock.called).to.be.false;
	});
});
