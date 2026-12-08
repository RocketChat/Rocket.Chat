import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker } from 'jest-mock';
import sinon from 'sinon';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);

const settings = {
	get: mocks.fn<(key: string) => unknown>(),
	watch: mocks.fn(),
};

const readReceiptsModel = {
	findOlderThan: mocks.fn<(cutoff: Date) => unknown>(),
	removeByIds: mocks.fn<(...args: unknown[]) => Promise<unknown>>(),
};

const readReceiptsArchiveModel = {
	insertMany: mocks.fn<(...args: unknown[]) => Promise<unknown>>(),
};

const messagesModel = {
	setReceiptsArchivedById: mocks.fn<(...args: unknown[]) => Promise<unknown>>(),
};

describe('Read Receipts Archive', () => {
	let archiveOldReadReceipts: (typeof import('./readReceiptsArchive'))['archiveOldReadReceipts'];

	let clock: sinon.SinonFakeTimers;

	before(() => {
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: mocks.fn().mockImplementation(() => ({
					info: mocks.fn(),
					error: mocks.fn(),
				})),
			},
		});
		mock.module('../../../server/settings', { exports: { settings } });
		mock.module('@rocket.chat/cron', {
			exports: {
				cronJobs: {
					add: mocks.fn(),
					has: mocks.fn(),
					remove: mocks.fn(),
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
		mocks.clearAllMocks();
		clock = sinon.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
	});

	afterEach(() => {
		clock.restore();
	});

	it('should use default retention days and batch size when settings are not available', async () => {
		settings.get.mockReturnValue(undefined);

		const limitMock = mocks.fn().mockReturnValue({ toArray: mocks.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]) });
		readReceiptsModel.findOlderThan.mockReturnValue({ limit: limitMock });

		await archiveOldReadReceipts();

		expect(readReceiptsModel.findOlderThan).toHaveBeenCalled();
		expect(limitMock).toHaveBeenCalledWith(10000); // Default batch size
		const cutoffDate = readReceiptsModel.findOlderThan.mock.calls[0][0];
		const daysDiff = Math.floor((Date.now() - cutoffDate.getTime()) / (24 * 60 * 60 * 1000));
		expect(daysDiff).toBe(30); // Default 30 days
	});

	it('should use configured retention days and batch size', async () => {
		settings.get.mockImplementation((key: string) => {
			if (key === 'Message_Read_Receipt_Archive_Retention_Days') return 45;
			if (key === 'Message_Read_Receipt_Archive_Batch_Size') return 5000;
			return undefined;
		});

		const limitMock = mocks.fn().mockReturnValue({ toArray: mocks.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]) });
		readReceiptsModel.findOlderThan.mockReturnValue({ limit: limitMock });

		await archiveOldReadReceipts();

		expect(readReceiptsModel.findOlderThan).toHaveBeenCalled();
		expect(limitMock).toHaveBeenCalledWith(5000); // Custom batch size
		const cutoffDate = readReceiptsModel.findOlderThan.mock.calls[0][0];
		const daysDiff = Math.floor((Date.now() - cutoffDate.getTime()) / (24 * 60 * 60 * 1000));
		expect(daysDiff).toBe(45);
	});

	it('should not process when no old receipts found', async () => {
		settings.get.mockReturnValue(30);

		const limitMock = mocks.fn().mockReturnValue({ toArray: mocks.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue([]) });
		readReceiptsModel.findOlderThan.mockReturnValue({ limit: limitMock });

		await archiveOldReadReceipts();

		expect(readReceiptsArchiveModel.insertMany).not.toHaveBeenCalled();
		expect(messagesModel.setReceiptsArchivedById).not.toHaveBeenCalled();
		expect(readReceiptsModel.removeByIds).not.toHaveBeenCalled();
	});

	it('should archive old receipts in single batch and mark messages', async () => {
		settings.get.mockReturnValue(30);

		const oldReceipts = [
			{ _id: '1', messageId: 'msg1', userId: 'user1', ts: new Date('2020-01-01') },
			{ _id: '2', messageId: 'msg2', userId: 'user2', ts: new Date('2020-01-02') },
			{ _id: '3', messageId: 'msg1', userId: 'user3', ts: new Date('2020-01-03') },
		];

		const limitMock = mocks
			.fn()
			.mockReturnValue({ toArray: mocks.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(oldReceipts) });
		readReceiptsModel.findOlderThan.mockReturnValue({ limit: limitMock });
		readReceiptsArchiveModel.insertMany.mockResolvedValue({ insertedCount: 3 });
		messagesModel.setReceiptsArchivedById.mockResolvedValue({ modifiedCount: 2 });
		readReceiptsModel.removeByIds.mockResolvedValue({ deletedCount: 3 });

		await archiveOldReadReceipts();

		// Verify insertMany was called with receipts
		expect(readReceiptsArchiveModel.insertMany).toHaveBeenCalledWith(oldReceipts, { ordered: false });

		// Verify messages were marked
		expect(messagesModel.setReceiptsArchivedById).toHaveBeenCalledWith(['msg1', 'msg2'], true);

		// Verify old receipts were deleted by ID
		expect(readReceiptsModel.removeByIds).toHaveBeenCalledWith(['1', '2', '3']);
	});

	it('should process multiple batches with delay', async () => {
		settings.get.mockImplementation((key: string) => {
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
		const limitMock = mocks.fn().mockImplementation(() => ({
			toArray: mocks.fn().mockImplementation(() => {
				callCount++;
				if (callCount === 1) return Promise.resolve(batch1);
				if (callCount === 2) return Promise.resolve(batch2);
				return Promise.resolve([]);
			}),
		}));

		readReceiptsModel.findOlderThan.mockReturnValue({ limit: limitMock });
		readReceiptsArchiveModel.insertMany.mockResolvedValue({ insertedCount: 2 });
		messagesModel.setReceiptsArchivedById.mockResolvedValue({ modifiedCount: 1 });
		readReceiptsModel.removeByIds.mockResolvedValue({ deletedCount: 2 });

		const archivePromise = archiveOldReadReceipts();

		// Fast-forward timers for delays between batches
		await clock.runAllAsync();
		await archivePromise;

		// Should process 2 batches
		expect(readReceiptsArchiveModel.insertMany).toHaveBeenCalledTimes(2);
		expect(messagesModel.setReceiptsArchivedById).toHaveBeenCalledTimes(2);
		expect(readReceiptsModel.removeByIds).toHaveBeenCalledTimes(2);
	});

	it('should handle duplicate key errors gracefully', async () => {
		settings.get.mockReturnValue(30);

		const oldReceipts = [{ _id: '1', messageId: 'msg1', userId: 'user1', ts: new Date('2020-01-01') }];

		const limitMock = mocks
			.fn()
			.mockReturnValue({ toArray: mocks.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(oldReceipts) });
		readReceiptsModel.findOlderThan.mockReturnValue({ limit: limitMock });

		// Simulate duplicate key error
		const duplicateError = Object.assign(new Error('Duplicate key'), {
			code: 11000,
			result: { insertedCount: 0 },
		});
		readReceiptsArchiveModel.insertMany.mockRejectedValue(duplicateError);
		messagesModel.setReceiptsArchivedById.mockResolvedValue({ modifiedCount: 1 });
		readReceiptsModel.removeByIds.mockResolvedValue({ deletedCount: 1 });

		await archiveOldReadReceipts();

		// Should continue despite duplicate error
		expect(messagesModel.setReceiptsArchivedById).toHaveBeenCalled();
		expect(readReceiptsModel.removeByIds).toHaveBeenCalled();
	});

	it('should rethrow non-duplicate errors', async () => {
		settings.get.mockReturnValue(30);

		const oldReceipts = [{ _id: '1', messageId: 'msg1', userId: 'user1', ts: new Date('2020-01-01') }];

		const limitMock = mocks
			.fn()
			.mockReturnValue({ toArray: mocks.fn<(...args: unknown[]) => Promise<unknown>>().mockResolvedValue(oldReceipts) });
		readReceiptsModel.findOlderThan.mockReturnValue({ limit: limitMock });

		// Simulate other error
		const otherError = new Error('Connection failed');
		readReceiptsArchiveModel.insertMany.mockRejectedValue(otherError);

		await expect(archiveOldReadReceipts()).rejects.toThrow('Connection failed');
	});
});
