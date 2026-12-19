import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IExportOperation } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import Sinon from 'sinon';

let exportOperation: IExportOperation | null = null;

const uploadZipFileStub = Sinon.stub().resolves({ _id: 'file1' });

const modelsMock = {
	ExportOperations: {
		findLastOperationByUser: async (userId: string, fullExport = false) => {
			if (exportOperation?.userId === userId && exportOperation?.fullExport === fullExport) {
				return exportOperation;
			}
		},
		countAllPendingBeforeMyRequest: async (requestDay: Date) => {
			if (
				exportOperation &&
				exportOperation.createdAt < requestDay &&
				exportOperation.status !== 'completed' &&
				exportOperation.status !== 'skipped'
			) {
				return 1;
			}
			return 0;
		},
		create: async (data: any) => {
			exportOperation = {
				userNameTable: null, // need to keep this null for testing purposes
				...data,
				_id: 'exportOp1',
				createdAt: new Date(),
			};
			return exportOperation?._id as IExportOperation['_id'];
		},
		updateOperation: async (data: IExportOperation) => {
			if (exportOperation && exportOperation._id === data._id) {
				exportOperation = { ...exportOperation, ...data };
			}
			return { modifiedCount: 1 };
		},

		findOnePending: async () => {
			if (exportOperation && exportOperation.status !== 'completed' && exportOperation.status !== 'skipped') {
				return exportOperation;
			}
			return null;
		},
	},
	UserDataFiles: {
		findOneById: async (fileId: string) => {
			if (exportOperation?.fileId === fileId) {
				return {
					_id: fileId,
				};
			}
		},
		findLastFileByUser: async (userId: string) => {
			if (exportOperation?.userId === userId && exportOperation.fileId) {
				return {
					_id: exportOperation.fileId,
				};
			}
		},
	},
	Avatars: {
		findOneByName: async (_name: string) => {
			return null;
		},
	},
	Subscriptions: {
		findByUserId: (_userId: string) => {
			return [
				{
					rid: 'general',
				},
			];
		},
	},
	Messages: {
		findPaginated: (_query: object, _options: object) => {
			return {
				cursor: {
					toArray: async () => [
						{
							_id: 'msg1',
							rid: 'general',
							ts: new Date(),
							msg: 'Hello World',
							u: { _id: 'user1', username: 'userone' },
						},
						{
							_id: 'msg2',
							rid: 'general',
							ts: new Date(),
							msg: 'Second message',
							u: { _id: 'user2', username: 'usertwo' },
						},
					],
				},
				totalCount: Promise.resolve(0),
			};
		},
	},
};

let requestDataDownload: (args: { userData: { _id: string }; fullExport?: boolean }) => Promise<{
	requested: boolean;
	exportOperation: IExportOperation;
	url: string | null;
	pendingOperationsBeforeMyRequest: number;
}>;
let processDataDownloads: (typeof import('./processDataDownloads'))['processDataDownloads'];

describe('processDataDownloads', () => {
	before(async () => {
		mock.module('../../settings', {
			exports: {
				settings: {
					get: (_key: string) => {
						return undefined;
					},
				},
			},
		});
		mock.module('../i18n', {
			exports: {
				i18n: {
					t: (key: string) => key,
				},
			},
		});
		mock.module('./index', {
			exports: {
				getPath: (fileId: string) => `/data-download/${fileId}`,
			},
		});
		mock.module('../media/file-upload', {
			exports: {
				FileUpload: {
					copy: async (fileId: string, _options: any) => {
						return `copied-${fileId}`;
					},
				},
			},
		});
		mock.module('../utils/getURL', {
			exports: {
				getURL: (path: string) => `https://example.com${path}`,
			},
		});
		mock.module('./copyFileUpload', {
			exports: {
				copyFileUpload: (_attachmentData: { _id: string; name: string }, _assetsPath: string) => {
					return Promise.resolve();
				},
			},
		});
		mock.module('./getRoomData', {
			exports: {
				getRoomData: Sinon.stub().resolves({
					roomId: 'GENERAL',
					roomName: 'general',
					type: 'c',
					exportedCount: 0,
					status: 'pending',
					userId: 'user1',
					targetFile: 'general.json',
				}),
			},
		});
		mock.module('./sendEmail', {
			exports: {
				sendEmail: Sinon.stub().resolves(),
			},
		});
		mock.module('./uploadZipFile', {
			exports: {
				uploadZipFile: uploadZipFileStub,
			},
		});
		({ requestDataDownload } = (await import('../../meteor-methods/platform/requestDataDownload')) as unknown as {
			requestDataDownload: typeof requestDataDownload;
		});
		({ processDataDownloads } = await import('./processDataDownloads'));
	});

	after(() => mock.restoreAll());

	const userData = { _id: 'user1', username: 'userone' };

	const registerModels = () => {
		mockModel('ExportOperations', modelsMock.ExportOperations);
		mockModel('UserDataFiles', modelsMock.UserDataFiles);
		mockModel('Avatars', modelsMock.Avatars);
		mockModel('Subscriptions', modelsMock.Subscriptions);
		mockModel('Messages', modelsMock.Messages);
	};

	describe('requestDataDownload', () => {
		before(registerModels);

		beforeEach(() => {
			exportOperation = null;
		});

		it('should create a new export operation if none exists', async () => {
			const result = await requestDataDownload({ userData, fullExport: false });

			expect(result.requested).to.be.true;
			expect(result.exportOperation).to.exist;
			expect(result.exportOperation.userId).to.equal('user1');
			expect(result.exportOperation.fullExport).to.be.false;
			expect(result.url).to.be.null;
			expect(result.pendingOperationsBeforeMyRequest).to.equal(0);
			expect(result.exportOperation.status).to.equal('pending');
		});
	});

	describe('export user data', async () => {
		before(registerModels);

		beforeEach(() => {
			exportOperation = null;
		});
		it('should process data download for pending export operations', async () => {
			await requestDataDownload({ userData, fullExport: true });

			expect(exportOperation).to.not.be.null;
			expect(exportOperation?.userId).to.equal('user1');
			expect(exportOperation?.fullExport).to.be.true;
			expect(exportOperation?.status).to.equal('pending');

			await processDataDownloads();

			expect(exportOperation?.status).to.equal('completed');
			expect(exportOperation?.fileId).to.equal('file1');
			expect(exportOperation?.generatedUserFile).to.be.true;
			expect(exportOperation?.roomList).to.have.lengthOf(1);
			expect(exportOperation?.roomList?.[0].roomId).to.equal('GENERAL');
			expect(exportOperation?.roomList?.[0].exportedCount).to.equal(2);
			expect(exportOperation?.exportPath).to.be.string;

			expect(fs.readFileSync(`${exportOperation?.exportPath}/${exportOperation?.roomList?.[0].targetFile}`, 'utf-8')).to.contain(
				'Hello World',
			);
			expect(exportOperation?.generatedFile).to.be.string;
			expect(fs.existsSync(exportOperation?.generatedFile as string)).to.be.true;
		});
	});

	// Temporary files are lost when the server restarts mid-export.
	describe('resume an upload whose temporary files are gone', () => {
		before(registerModels);

		const missingPath = '/nonexistent/rocketchat-export';

		const currentOperation = () => exportOperation as IExportOperation;

		const interruptUpload = async (changes: Partial<IExportOperation>, fullExport = true) => {
			exportOperation = null;
			await requestDataDownload({ userData, fullExport });
			await processDataDownloads();

			exportOperation = {
				...currentOperation(),
				status: 'uploading',
				generatedFile: `${missingPath}.zip`,
				...changes,
			};
			uploadZipFileStub.resetHistory();
		};

		it('should rebuild the zip from the export folder and upload it', async () => {
			await interruptUpload({});

			await processDataDownloads();

			expect(exportOperation?.status).to.equal('completed');
			expect(uploadZipFileStub.calledOnce).to.be.true;
			const [uploadedFile] = uploadZipFileStub.firstCall.args;
			expect(uploadedFile).to.not.equal(`${missingPath}.zip`);
			expect(fs.existsSync(uploadedFile)).to.be.true;
		});

		it('should skip the operation when the export folder is gone too, so it stops blocking the queue', async () => {
			await interruptUpload({ exportPath: missingPath });

			await processDataDownloads();

			expect(exportOperation?.status).to.equal('skipped');
			expect(uploadZipFileStub.called).to.be.false;
		});

		it('should upload the zip when it survived but the export folder is gone', async () => {
			const survivingZip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'export-')), 'export.zip');
			fs.writeFileSync(survivingZip, 'zip');
			const lostExportPath = path.join(os.tmpdir(), `lost-export-${Date.now()}`);
			await interruptUpload({ exportPath: lostExportPath, generatedFile: survivingZip });

			await processDataDownloads();

			expect(exportOperation?.status).to.equal('completed');
			expect(uploadZipFileStub.calledOnceWith(survivingZip)).to.be.true;
		});

		it('should let the user request a new download after the operation is skipped', async () => {
			await interruptUpload({ exportPath: missingPath });
			await processDataDownloads();

			const result = await requestDataDownload({ userData, fullExport: true });

			expect(result.requested).to.be.true;
			expect(result.exportOperation.status).to.equal('pending');
		});

		it('should count the queue ahead of the new request, not of the skipped one', async () => {
			const skippedAt = new Date(Date.now() - 60 * 60 * 1000);
			await interruptUpload({ exportPath: missingPath, createdAt: skippedAt });
			await processDataDownloads();
			const countSpy = Sinon.spy(modelsMock.ExportOperations, 'countAllPendingBeforeMyRequest');

			try {
				await requestDataDownload({ userData, fullExport: true });

				expect(countSpy.firstCall.args[0].getTime()).to.be.greaterThan(skippedAt.getTime());
			} finally {
				countSpy.restore();
			}
		});

		it('should skip an HTML export whose export folder is gone', async () => {
			await interruptUpload({ exportPath: missingPath }, false);

			await processDataDownloads();

			expect(exportOperation?.status).to.equal('skipped');
			expect(uploadZipFileStub.called).to.be.false;
		});

		it('should skip an export saved without the user file flag whose export folder is gone', async () => {
			await interruptUpload({ exportPath: missingPath, generatedUserFile: false }, false);

			await processDataDownloads();

			expect(exportOperation?.status).to.equal('skipped');
			expect(uploadZipFileStub.called).to.be.false;
		});

		it('should upload a surviving zip without recreating the export folder', async () => {
			const survivingZip = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'export-')), 'export.zip');
			fs.writeFileSync(survivingZip, 'zip');
			const lostExportPath = path.join(os.tmpdir(), `lost-export-${Date.now()}`);
			await interruptUpload({ exportPath: lostExportPath, generatedFile: survivingZip, generatedUserFile: false, generatedAvatar: false });

			await processDataDownloads();

			expect(exportOperation?.status).to.equal('completed');
			expect(uploadZipFileStub.calledOnceWith(survivingZip)).to.be.true;
			expect(fs.existsSync(lostExportPath)).to.be.false;
		});
	});
});
