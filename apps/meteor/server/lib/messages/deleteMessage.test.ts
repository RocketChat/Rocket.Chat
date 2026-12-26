import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const modelsMock = {
	Messages: {
		findOneById: sinon.stub(),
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
	Uploads: {
		updateOne: sinon.stub(),
	},
	ReadReceipts: {
		removeByMessageId: sinon.stub(),
	},
	ReadReceiptsArchive: {
		removeByMessageId: sinon.stub(),
	},
};

const settingsMap = new Map<string, unknown>();
const deleteUploadMock = sinon.stub();
const beforeDeleteMock = sinon.stub();
const broadcastMock = sinon.stub();

let deleteMessage: typeof import('./deleteMessage').deleteMessage;

const baseUser = { _id: 'user-1', username: 'alice', name: 'Alice' } as IUser;
const baseMessage = (overrides: Partial<IMessage>): IMessage =>
	({
		_id: 'msg-1',
		rid: 'room-1',
		msg: '',
		ts: new Date(),
		u: { _id: 'user-1', username: 'alice' },
		_updatedAt: new Date(),
		...overrides,
	}) as IMessage;

describe('deleteMessage', () => {
	before(async () => {
		mock.module('@rocket.chat/apps', {
			exports: {
				AppEvents: { IPreMessageDeletePrevent: 'IPreMessageDeletePrevent', IPostMessageDeleted: 'IPostMessageDeleted' },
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
				settings: { get: (key: string) => settingsMap.get(key) ?? false },
			},
		});
		mock.module('../authorization/canDeleteMessage', {
			exports: { canDeleteMessageAsync: sinon.stub() },
		});
		mock.module('../callbacks', {
			exports: { callbacks: { run: sinon.stub().resolves() } },
		});
		mock.module('../media/file-upload', {
			exports: { FileUpload: { getStore: () => ({ deleteById: deleteUploadMock }) } },
		});
		mock.module('../notifyListener', {
			exports: {
				notifyOnRoomChangedById: sinon.stub(),
				notifyOnMessageChange: sinon.stub(),
				notifyOnSubscriptionChangedByRoomIdAndUserIds: sinon.stub(),
			},
		});
		({ deleteMessage } = await import('./deleteMessage'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', modelsMock.Messages);
		mockModel('Rooms', modelsMock.Rooms);
		mockModel('Uploads', modelsMock.Uploads);
		mockModel('ReadReceipts', modelsMock.ReadReceipts);
		mockModel('ReadReceiptsArchive', modelsMock.ReadReceiptsArchive);
	});

	beforeEach(() => {
		settingsMap.clear();
		[
			...Object.values(modelsMock.Messages),
			...Object.values(modelsMock.Rooms),
			modelsMock.Uploads.updateOne,
			modelsMock.ReadReceipts.removeByMessageId,
			modelsMock.ReadReceiptsArchive.removeByMessageId,
			deleteUploadMock,
			beforeDeleteMock,
			broadcastMock,
		].forEach((stub) => stub.reset());

		modelsMock.Rooms.findOneById.resolves({ _id: 'room-1' });
		beforeDeleteMock.resolves();
	});

	it('should delete message.file._id when message.files is empty', async () => {
		const message = baseMessage({
			file: { _id: 'orig-file', name: 'image.png', type: 'image/png' },
			files: [],
		});
		modelsMock.Messages.findOneById.resolves(message);

		await deleteMessage(message, baseUser);

		expect(deleteUploadMock.calledOnceWithExactly('orig-file')).to.be.true;
	});

	it('should delete both message.file._id and thumbnail IDs when message.files omits the original file', async () => {
		const message = baseMessage({
			file: { _id: 'orig-file', name: 'image.png', type: 'image/png' },
			files: [{ _id: 'thumb-file', name: 'thumb-image.png', type: 'image/png' }],
		});
		modelsMock.Messages.findOneById.resolves(message);

		await deleteMessage(message, baseUser);

		expect(deleteUploadMock.getCalls().map((call) => call.args[0])).to.deep.equal(['orig-file', 'thumb-file']);
	});

	it('should deduplicate file IDs present in both message.file and message.files', async () => {
		const message = baseMessage({
			file: { _id: 'orig-file', name: 'image.png', type: 'image/png' },
			files: [
				{ _id: 'orig-file', name: 'image.png', type: 'image/png' },
				{ _id: 'thumb-file', name: 'thumb-image.png', type: 'image/png' },
			],
		});
		modelsMock.Messages.findOneById.resolves(message);

		await deleteMessage(message, baseUser);

		expect(deleteUploadMock.getCalls().map((call) => call.args[0])).to.deep.equal(['orig-file', 'thumb-file']);
	});

	it('should hide message.file._id when Message_KeepHistory is enabled and message.files omits it', async () => {
		settingsMap.set('Message_KeepHistory', true);
		const message = baseMessage({
			file: { _id: 'orig-file', name: 'image.png', type: 'image/png' },
			files: [{ _id: 'thumb-file', name: 'thumb-image.png', type: 'image/png' }],
		});
		modelsMock.Messages.findOneById.resolves(message);

		await deleteMessage(message, baseUser);

		expect(deleteUploadMock.called).to.be.false;
		expect(modelsMock.Uploads.updateOne.getCalls().map((call) => call.args[0])).to.deep.equal([{ _id: 'orig-file' }, { _id: 'thumb-file' }]);
	});
});
