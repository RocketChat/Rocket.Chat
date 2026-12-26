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
const callbacksRunMock = sinon.stub();
const systemLoggerErrorMock = sinon.stub();
let uploadsStoreMock: { deleteById: typeof deleteUploadMock } | undefined;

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
			exports: { callbacks: { run: callbacksRunMock } },
		});
		mock.module('../logger/system', {
			exports: { SystemLogger: { error: systemLoggerErrorMock } },
		});
		mock.module('../media/file-upload', {
			exports: { FileUpload: { getStore: () => uploadsStoreMock } },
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
			callbacksRunMock,
			systemLoggerErrorMock,
		].forEach((stub) => stub.reset());

		modelsMock.Messages.getLastVisibleUserMessageSentByRoomId.resolves(null);
		modelsMock.Rooms.findOneById.resolves({ _id: 'room-1' });
		modelsMock.Uploads.updateOne.resolves();
		beforeDeleteMock.resolves();
		callbacksRunMock.resolves();
		deleteUploadMock.resolves();
		uploadsStoreMock = { deleteById: deleteUploadMock };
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
		expect(modelsMock.Uploads.updateOne.getCalls().map((call) => call.args)).to.deep.equal([
			[{ _id: 'orig-file' }, { $set: { _hidden: true } }],
			[{ _id: 'thumb-file' }, { $set: { _hidden: true } }],
		]);
	});

	it('should continue deleting remaining uploads, finish cleanup, and throw when deleting an upload fails', async () => {
		const message = baseMessage({
			file: { _id: 'orig-file', name: 'image.png', type: 'image/png' },
			files: [{ _id: 'thumb-file', name: 'thumb-image.png', type: 'image/png' }],
		});
		modelsMock.Messages.findOneById.resolves(message);
		const storageError = new Error('storage unavailable');
		deleteUploadMock.withArgs('orig-file').rejects(storageError);

		let caughtError: unknown;
		try {
			await deleteMessage(message, baseUser);
		} catch (err) {
			caughtError = err;
		}

		expect(caughtError).to.be.an('error').with.property('message').that.includes('orig-file');
		expect(caughtError).to.have.property('message').that.not.includes('thumb-file');
		expect(deleteUploadMock.getCalls().map((call) => call.args[0])).to.deep.equal(['orig-file', 'thumb-file']);
		expect(systemLoggerErrorMock.calledOnce).to.be.true;
		expect(broadcastMock.calledOnceWithExactly('notify.deleteMessage', 'room-1', { _id: 'msg-1' })).to.be.true;
		expect(modelsMock.Rooms.decreaseMessageCountById.calledOnceWithExactly('room-1', 1)).to.be.true;
		expect(callbacksRunMock.calledOnce).to.be.true;
	});

	it('should continue hiding remaining uploads, finish cleanup, and throw when hiding an upload fails', async () => {
		settingsMap.set('Message_KeepHistory', true);
		const message = baseMessage({
			file: { _id: 'orig-file', name: 'image.png', type: 'image/png' },
			files: [{ _id: 'thumb-file', name: 'thumb-image.png', type: 'image/png' }],
		});
		modelsMock.Messages.findOneById.resolves(message);
		modelsMock.Uploads.updateOne.withArgs({ _id: 'orig-file' }).rejects(new Error('db write failed'));

		let caughtError: unknown;
		try {
			await deleteMessage(message, baseUser);
		} catch (err) {
			caughtError = err;
		}

		expect(caughtError).to.be.an('error').with.property('message').that.includes('orig-file');
		expect(caughtError).to.have.property('message').that.not.includes('thumb-file');
		expect(modelsMock.Uploads.updateOne.getCalls().map((call) => call.args)).to.deep.equal([
			[{ _id: 'orig-file' }, { $set: { _hidden: true } }],
			[{ _id: 'thumb-file' }, { $set: { _hidden: true } }],
		]);
		expect(systemLoggerErrorMock.calledOnce).to.be.true;
		expect(modelsMock.Rooms.decreaseMessageCountById.calledOnceWithExactly('room-1', 1)).to.be.true;
		expect(callbacksRunMock.calledOnce).to.be.true;
	});

	it('should derive upload IDs from the persisted message instead of caller-supplied fields', async () => {
		const persistedMessage = baseMessage({
			file: { _id: 'real-file', name: 'real.png', type: 'image/png' },
			files: [{ _id: 'real-thumb', name: 'thumb-real.png', type: 'image/png' }],
		});
		const callerMessage = baseMessage({
			file: { _id: 'spoofed-file', name: 'other.png', type: 'image/png' },
			files: [{ _id: 'spoofed-thumb', name: 'thumb-other.png', type: 'image/png' }],
		});
		modelsMock.Messages.findOneById.resolves(persistedMessage);

		await deleteMessage(callerMessage, baseUser);

		expect(deleteUploadMock.getCalls().map((call) => call.args[0])).to.deep.equal(['real-file', 'real-thumb']);
	});

	it('should skip upload deletion and room count decrement when the persisted message is not found', async () => {
		const callerMessage = baseMessage({
			file: { _id: 'spoofed-file', name: 'other.png', type: 'image/png' },
			files: [],
		});
		modelsMock.Messages.findOneById.resolves(null);

		await deleteMessage(callerMessage, baseUser);

		expect(deleteUploadMock.called).to.be.false;
		expect(modelsMock.Rooms.decreaseMessageCountById.called).to.be.false;
	});

	it('should pass a zero count delta to resetLastMessageById when the persisted message is missing', async () => {
		settingsMap.set('Store_Last_Message', true);
		const callerMessage = baseMessage({});
		modelsMock.Messages.findOneById.resolves(null);

		await deleteMessage(callerMessage, baseUser);

		expect(modelsMock.Rooms.resetLastMessageById.calledOnceWithExactly('room-1', null, 0)).to.be.true;
	});

	it('should not fall back to hiding uploads when the Uploads store is missing on delete', async () => {
		uploadsStoreMock = undefined;
		const message = baseMessage({
			file: { _id: 'orig-file', name: 'image.png', type: 'image/png' },
			files: [{ _id: 'thumb-file', name: 'thumb-image.png', type: 'image/png' }],
		});
		modelsMock.Messages.findOneById.resolves(message);

		let caughtError: unknown;
		try {
			await deleteMessage(message, baseUser);
		} catch (err) {
			caughtError = err;
		}

		expect(caughtError).to.be.an('error').with.property('message').that.includes('orig-file');
		expect(caughtError).to.have.property('message').that.includes('thumb-file');
		expect(modelsMock.Uploads.updateOne.called).to.be.false;
		expect(systemLoggerErrorMock.callCount).to.equal(2);
		expect(broadcastMock.calledOnceWithExactly('notify.deleteMessage', 'room-1', { _id: 'msg-1' })).to.be.true;
		expect(modelsMock.Rooms.decreaseMessageCountById.calledOnceWithExactly('room-1', 1)).to.be.true;
		expect(callbacksRunMock.calledOnce).to.be.true;
	});

	it('should not decrement room count when retrying deletion of an already hidden message', async () => {
		settingsMap.set('Message_KeepHistory', true);
		const hiddenMessage = baseMessage({
			_hidden: true,
			file: { _id: 'orig-file', name: 'image.png', type: 'image/png' },
			files: [{ _id: 'thumb-file', name: 'thumb-image.png', type: 'image/png' }],
		});
		modelsMock.Messages.findOneById.resolves(hiddenMessage);

		await deleteMessage(hiddenMessage, baseUser);

		expect(modelsMock.Uploads.updateOne.getCalls().map((call) => call.args)).to.deep.equal([
			[{ _id: 'orig-file' }, { $set: { _hidden: true } }],
			[{ _id: 'thumb-file' }, { $set: { _hidden: true } }],
		]);
		expect(modelsMock.Rooms.decreaseMessageCountById.called).to.be.false;

		settingsMap.set('Store_Last_Message', true);
		await deleteMessage(hiddenMessage, baseUser);

		expect(modelsMock.Rooms.resetLastMessageById.calledOnceWithExactly('room-1', null, 0)).to.be.true;
	});
});
