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
	Subscriptions: {
		removeUnreadThreadsByRoomId: sinon.stub(),
	},
	ReadReceipts: {
		removeByMessageId: sinon.stub(),
	},
	ReadReceiptsArchive: {
		removeByMessageId: sinon.stub(),
	},
};

const broadcastMock = sinon.stub();
const beforeDeleteMock = sinon.stub();
const notifyOnMessageChangeMock = sinon.stub();
const notifyOnRoomChangedByIdMock = sinon.stub();
const notifyOnSubscriptionChangedByRoomIdAndUserIdsMock = sinon.stub();
const callbacksRunMock = sinon.stub();

let deleteMessage: typeof import('./deleteMessage').deleteMessage;

describe('deleteMessage', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', {
			exports: {
				AppEvents: {
					IPreMessageDeletePrevent: 'IPreMessageDeletePrevent',
					IPostMessageDeleted: 'IPostMessageDeleted',
				},
				Apps: { self: undefined },
			},
		});
		mock.module('@rocket.chat/core-services', {
			exports: {
				api: { broadcast: broadcastMock },
				Message: { beforeDelete: beforeDeleteMock },
				ClientSafeError: Error,
			},
		});
		mock.module('../../settings', {
			exports: {
				settings: {
					get: () => false,
				},
			},
		});
		mock.module('../authorization/canDeleteMessage', {
			exports: {
				canDeleteMessageAsync: sinon.stub().resolves(true),
			},
		});
		mock.module('../callbacks', {
			exports: {
				callbacks: {
					run: callbacksRunMock,
				},
			},
		});
		mock.module('../media/file-upload', {
			exports: {
				FileUpload: {
					getStore: sinon.stub().returns({ deleteById: sinon.stub().resolves() }),
				},
			},
		});
		mock.module('../notifyListener', {
			exports: {
				notifyOnMessageChange: notifyOnMessageChangeMock,
				notifyOnRoomChangedById: notifyOnRoomChangedByIdMock,
				notifyOnSubscriptionChangedByRoomIdAndUserIds: notifyOnSubscriptionChangedByRoomIdAndUserIdsMock,
			},
		});

		({ deleteMessage } = await import('./deleteMessage'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', modelsMock.Messages);
		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('ReadReceipts', modelsMock.ReadReceipts);
		mockModel('ReadReceiptsArchive', modelsMock.ReadReceiptsArchive);
	});

	const user = createFakeUser();
	const room = createFakeRoom();
	const parentMessage = createFakeMessage({ rid: room._id, tcount: 2 });

	const threadReply = (overrides: Partial<IThreadMessage> = {}) =>
		createFakeMessage<IThreadMessage>({
			rid: room._id,
			tmid: parentMessage._id,
			u: { _id: user._id, username: user.username ?? 'user', name: user.name },
			...overrides,
		});

	beforeEach(() => {
		[
			...Object.values(modelsMock.Messages),
			...Object.values(modelsMock.Rooms),
			...Object.values(modelsMock.Subscriptions),
			...Object.values(modelsMock.ReadReceipts),
			...Object.values(modelsMock.ReadReceiptsArchive),
			broadcastMock,
			beforeDeleteMock,
			notifyOnMessageChangeMock,
			notifyOnRoomChangedByIdMock,
			notifyOnSubscriptionChangedByRoomIdAndUserIdsMock,
			callbacksRunMock,
		].forEach((stub) => stub.reset());

		modelsMock.Rooms.findOneById.resolves(room);
		modelsMock.Subscriptions.removeUnreadThreadsByRoomId.resolves({ modifiedCount: 0 });
		beforeDeleteMock.resolves();
		callbacksRunMock.resolves();
	});

	it('should notify thread parent message change when reply count decreases from 2 to 1', async () => {
		const reply = threadReply();
		modelsMock.Messages.findOneById.resolves(reply);
		modelsMock.Messages.decreaseReplyCountById.resolves({ ...parentMessage, tcount: 1 });

		await deleteMessage(reply, user);

		expect(modelsMock.Messages.decreaseReplyCountById.calledOnceWithExactly(parentMessage._id, -1)).to.be.true;
		expect(notifyOnMessageChangeMock.calledOnceWithExactly({ id: parentMessage._id })).to.be.true;
	});

	it('should notify thread parent message change when reply count decreases from 1 to 0', async () => {
		const reply = threadReply();
		modelsMock.Messages.findOneById.resolves(reply);
		modelsMock.Messages.decreaseReplyCountById.resolves({ ...parentMessage, tcount: 0 });

		await deleteMessage(reply, user);

		expect(modelsMock.Messages.decreaseReplyCountById.calledOnceWithExactly(parentMessage._id, -1)).to.be.true;
		expect(notifyOnMessageChangeMock.calledOnceWithExactly({ id: parentMessage._id })).to.be.true;
	});

	it('should not notify thread parent message change when decreaseReplyCountById returns null or undefined', async () => {
		const reply = threadReply();
		modelsMock.Messages.findOneById.resolves(reply);

		modelsMock.Messages.decreaseReplyCountById.resolves(null);
		await deleteMessage(reply, user);
		expect(notifyOnMessageChangeMock.called).to.be.false;

		modelsMock.Messages.decreaseReplyCountById.resolves(undefined);
		await deleteMessage(reply, user);
		expect(notifyOnMessageChangeMock.called).to.be.false;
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
