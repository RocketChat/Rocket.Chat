import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const settings = {
	get: sinon.stub<[string], unknown>(),
	watch: sinon.stub(),
};

const readReceiptsModel = {
	findOlderThan: sinon.stub<[Date], unknown>(),
	removeByIds: sinon.stub<unknown[], Promise<unknown>>(),
};

const readReceiptsArchiveModel = {
	insertMany: sinon.stub<unknown[], Promise<unknown>>(),
};

const messagesModel = {
	setReceiptsArchivedById: sinon.stub<unknown[], Promise<unknown>>(),
};

describe('Read Receipts Archive', () => {
	let archiveOldReadReceipts: (typeof import('./readReceiptsArchive'))['archiveOldReadReceipts'];

	let clock: sinon.SinonFakeTimers;

	before(() => {
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: sinon.stub().callsFake(() => ({
					info: sinon.stub(),
					error: sinon.stub(),
				})),
			},
		});
		mock.module('../../../server/settings', { exports: { settings } });
		mock.module('@rocket.chat/cron', {
			exports: {
				cronJobs: {
					add: sinon.stub(),
					has: sinon.stub(),
					remove: sinon.stub(),
				},
			},
		});
		mockModel('ReadReceipts', readReceiptsModel);
		mockModel('ReadReceiptsArchive', readReceiptsArchiveModel);
		mockModel('Messages', messagesModel);
		({ archiveOldReadReceipts } = requireFresh<typeof import('./readReceiptsArchive')>(require, './readReceiptsArchive'));
	});

	after(() => {
		mock.restoreAll();
	});

	beforeEach(() => {
		settings.get.resetHistory();
		settings.watch.resetHistory();
		readReceiptsModel.findOlderThan.resetHistory();
		readReceiptsModel.removeByIds.resetHistory();
		readReceiptsArchiveModel.insertMany.resetHistory();
		messagesModel.setReceiptsArchivedById.resetHistory();
		clock = sinon.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
	});

	afterEach(() => {
		clock.restore();
	});

	it('should use default retention days and batch size when settings are not available', async () => {
		settings.get.returns(undefined);

		const limitMock = sinon.stub().returns({ toArray: sinon.stub<unknown[], Promise<unknown>>().resolves([]) });
		readReceiptsModel.findOlderThan.returns({ limit: limitMock });

		await archiveOldReadReceipts();

		expect(readReceiptsModel.findOlderThan.called).to.be.true;
		sinon.assert.calledWithExactly(limitMock, 10000); // Default batch size
		const cutoffDate = readReceiptsModel.findOlderThan.args[0][0];
		const daysDiff = Math.floor((Date.now() - cutoffDate.getTime()) / (24 * 60 * 60 * 1000));
		expect(daysDiff).to.equal(30); // Default 30 days
	});

	it('should use configured retention days and batch size', async () => {
		settings.get.callsFake((key: string) => {
			if (key === 'Message_Read_Receipt_Archive_Retention_Days') return 45;
			if (key === 'Message_Read_Receipt_Archive_Batch_Size') return 5000;
			return undefined;
		});

		const limitMock = sinon.stub().returns({ toArray: sinon.stub<unknown[], Promise<unknown>>().resolves([]) });
		readReceiptsModel.findOlderThan.returns({ limit: limitMock });

		await archiveOldReadReceipts();

		expect(readReceiptsModel.findOlderThan.called).to.be.true;
		sinon.assert.calledWithExactly(limitMock, 5000); // Custom batch size
		const cutoffDate = readReceiptsModel.findOlderThan.args[0][0];
		const daysDiff = Math.floor((Date.now() - cutoffDate.getTime()) / (24 * 60 * 60 * 1000));
		expect(daysDiff).to.equal(45);
	});

	it('should not process when no old receipts found', async () => {
		settings.get.returns(30);

		const limitMock = sinon.stub().returns({ toArray: sinon.stub<unknown[], Promise<unknown>>().resolves([]) });
		readReceiptsModel.findOlderThan.returns({ limit: limitMock });

		await archiveOldReadReceipts();

		expect(readReceiptsArchiveModel.insertMany.called).to.be.false;
		expect(messagesModel.setReceiptsArchivedById.called).to.be.false;
		expect(readReceiptsModel.removeByIds.called).to.be.false;
	});

	it('should archive old receipts in single batch and mark messages', async () => {
		settings.get.returns(30);

		const oldReceipts = [
			{ _id: '1', messageId: 'msg1', userId: 'user1', ts: new Date('2020-01-01') },
			{ _id: '2', messageId: 'msg2', userId: 'user2', ts: new Date('2020-01-02') },
			{ _id: '3', messageId: 'msg1', userId: 'user3', ts: new Date('2020-01-03') },
		];

		const limitMock = sinon.stub().returns({ toArray: sinon.stub<unknown[], Promise<unknown>>().resolves(oldReceipts) });
		readReceiptsModel.findOlderThan.returns({ limit: limitMock });
		readReceiptsArchiveModel.insertMany.resolves({ insertedCount: 3 });
		messagesModel.setReceiptsArchivedById.resolves({ modifiedCount: 2 });
		readReceiptsModel.removeByIds.resolves({ deletedCount: 3 });

		await archiveOldReadReceipts();

		// Verify insertMany was called with receipts
		sinon.assert.calledWithExactly(readReceiptsArchiveModel.insertMany, oldReceipts, { ordered: false });

		// Verify messages were marked
		sinon.assert.calledWithExactly(messagesModel.setReceiptsArchivedById, ['msg1', 'msg2'], true);

		// Verify old receipts were deleted by ID
		sinon.assert.calledWithExactly(readReceiptsModel.removeByIds, ['1', '2', '3']);
	});

	it('should process multiple batches with delay', async () => {
		settings.get.callsFake((key: string) => {
			if (key === 'Message_Read_Receipt_Archive_Retention_Days') return 30;
			if (key === 'Message_Read_Receipt_Archive_Batch_Size') return 2;
			return undefined;
		});

		const batch1 = [
			{ _id: '1', messageId: 'msg1', userId: 'user1', ts: new Date('2020-01-01') },
			{ _id: '2', messageId: 'msg2', userId: 'user2', ts: new Date('2020-01-02') },
		];
		const batch2 = [{ _id: '3', messageId: 'msg3', userId: 'user3', ts: new Date('2020-01-03') }];

		let callCount = 0;
		const limitMock = sinon.stub().callsFake(() => ({
			toArray: sinon.stub().callsFake(() => {
				callCount++;
				if (callCount === 1) return Promise.resolve(batch1);
				if (callCount === 2) return Promise.resolve(batch2);
				return Promise.resolve([]);
			}),
		}));

		readReceiptsModel.findOlderThan.returns({ limit: limitMock });
		readReceiptsArchiveModel.insertMany.resolves({ insertedCount: 2 });
		messagesModel.setReceiptsArchivedById.resolves({ modifiedCount: 1 });
		readReceiptsModel.removeByIds.resolves({ deletedCount: 2 });

		const archivePromise = archiveOldReadReceipts();

		// Fast-forward timers for delays between batches
		await clock.runAllAsync();
		await archivePromise;

		// Should process 2 batches
		expect(readReceiptsArchiveModel.insertMany.callCount).to.equal(2);
		expect(messagesModel.setReceiptsArchivedById.callCount).to.equal(2);
		expect(readReceiptsModel.removeByIds.callCount).to.equal(2);
	});

	it('should handle duplicate key errors gracefully', async () => {
		settings.get.returns(30);

		const oldReceipts = [{ _id: '1', messageId: 'msg1', userId: 'user1', ts: new Date('2020-01-01') }];

		const limitMock = sinon.stub().returns({ toArray: sinon.stub<unknown[], Promise<unknown>>().resolves(oldReceipts) });
		readReceiptsModel.findOlderThan.returns({ limit: limitMock });

		// Simulate duplicate key error
		const duplicateError = Object.assign(new Error('Duplicate key'), {
			code: 11000,
			result: { insertedCount: 0 },
		});
		readReceiptsArchiveModel.insertMany.rejects(duplicateError);
		messagesModel.setReceiptsArchivedById.resolves({ modifiedCount: 1 });
		readReceiptsModel.removeByIds.resolves({ deletedCount: 1 });

		await archiveOldReadReceipts();

		// Should continue despite duplicate error
		expect(messagesModel.setReceiptsArchivedById.called).to.be.true;
		expect(readReceiptsModel.removeByIds.called).to.be.true;
	});

	it('should rethrow non-duplicate errors', async () => {
		settings.get.returns(30);

		const oldReceipts = [{ _id: '1', messageId: 'msg1', userId: 'user1', ts: new Date('2020-01-01') }];

		const limitMock = sinon.stub().returns({ toArray: sinon.stub<unknown[], Promise<unknown>>().resolves(oldReceipts) });
		readReceiptsModel.findOlderThan.returns({ limit: limitMock });

		// Simulate other error
		const otherError = new Error('Connection failed');
		readReceiptsArchiveModel.insertMany.rejects(otherError);

		await expect(archiveOldReadReceipts()).to.be.rejectedWith('Connection failed');
	});
});
