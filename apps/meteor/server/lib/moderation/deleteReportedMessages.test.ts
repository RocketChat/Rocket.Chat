import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const settingsGet = sinon.stub();
const broadcast = sinon.stub();
const deleteById = sinon.stub();
const getStore = sinon.stub();

const modelsMock = {
	Messages: {
		find: sinon.stub(),
		cloneAndSaveAsHistoryByRecord: sinon.stub(),
		setHiddenByIds: sinon.stub(),
		deleteMany: sinon.stub(),
		setAsDeletedByIdsAndUser: sinon.stub(),
	},
	Uploads: {
		updateMany: sinon.stub(),
	},
	ReadReceipts: {
		removeByMessageIds: sinon.stub(),
	},
	ReadReceiptsArchive: {
		removeByMessageIds: sinon.stub(),
	},
};

let deleteReportedMessages: typeof import('./deleteReportedMessages').deleteReportedMessages;

const moderator = { _id: 'mod-id', name: 'Moderator', username: 'mod' } as IUser;

const cursorOf = (docs: unknown[]) => ({
	async *[Symbol.asyncIterator]() {
		yield* docs;
	},
});

describe('deleteReportedMessages', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', { exports: { api: { broadcast } } });
		mock.module('../../settings', { exports: { settings: { get: settingsGet } } });
		mock.module('../media/file-upload', { exports: { FileUpload: { getStore } } });
		({ deleteReportedMessages } = await import('./deleteReportedMessages'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', modelsMock.Messages);
		mockModel('Uploads', modelsMock.Uploads);
		mockModel('ReadReceipts', modelsMock.ReadReceipts);
		mockModel('ReadReceiptsArchive', modelsMock.ReadReceiptsArchive);
	});

	beforeEach(() => {
		settingsGet.reset();
		broadcast.reset();
		deleteById.reset();
		getStore.reset();
		[
			...Object.values(modelsMock.Messages),
			modelsMock.Uploads.updateMany,
			modelsMock.ReadReceipts.removeByMessageIds,
			modelsMock.ReadReceiptsArchive.removeByMessageIds,
		].forEach((stub) => stub.reset());

		getStore.withArgs('Uploads').returns({ deleteById });
		settingsGet.withArgs('Message_KeepHistory').returns(false);
		settingsGet.withArgs('Message_ShowDeletedStatus').returns(false);
		modelsMock.Messages.find.returns(cursorOf([]));
	});

	it('deletes all uploads referenced in message.file and message.files without duplicates when Message_KeepHistory is false', async () => {
		const messages = [
			{
				_id: 'msg-image',
				rid: 'GENERAL',
				file: { _id: 'orig-id' },
				files: [{ _id: 'orig-id' }, { _id: 'thumb-id' }],
			},
			{
				_id: 'msg-multi-only',
				rid: 'GENERAL',
				files: [{ _id: 'file-a' }, { _id: 'file-b' }],
			},
			{
				_id: 'msg-legacy',
				rid: 'GENERAL',
				file: { _id: 'legacy-id' },
			},
		] as unknown as IMessage[];

		await deleteReportedMessages(messages, moderator);

		expect(modelsMock.Messages.deleteMany.calledOnceWith({ _id: { $in: ['msg-image', 'msg-multi-only', 'msg-legacy'] } })).to.be.true;
		expect(deleteById.callCount).to.equal(5);
		expect(deleteById.getCalls().map((call) => call.args[0])).to.have.members([
			'orig-id',
			'thumb-id',
			'file-a',
			'file-b',
			'legacy-id',
		]);
		expect(broadcast.calledOnce).to.be.true;
	});

	it('marks all uploads referenced in message.file and message.files as hidden when Message_KeepHistory is true', async () => {
		settingsGet.withArgs('Message_KeepHistory').returns(true);

		const messages = [
			{
				_id: 'msg-image',
				rid: 'GENERAL',
				file: { _id: 'orig-id' },
				files: [{ _id: 'orig-id' }, { _id: 'thumb-id' }],
			},
			{
				_id: 'msg-files-only',
				rid: 'GENERAL',
				files: [{ _id: 'extra-id' }],
			},
		] as unknown as IMessage[];

		await deleteReportedMessages(messages, moderator);

		expect(modelsMock.Messages.setHiddenByIds.calledOnceWith(['msg-image', 'msg-files-only'], true)).to.be.true;
		expect(modelsMock.Uploads.updateMany.calledOnce).to.be.true;
		const [filter, update] = modelsMock.Uploads.updateMany.firstCall.args;
		expect(filter._id.$in).to.have.members(['orig-id', 'thumb-id', 'extra-id']);
		expect(update).to.deep.equal({ $set: { _hidden: true } });
		expect(deleteById.called).to.be.false;
	});
});
