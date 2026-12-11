import { Readable, Writable } from 'node:stream';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import type * as UploadImportFileModule from './uploadImportFile';

const stubs = {
	newOperation: sinon.stub(),
	importersGet: sinon.stub(),
	createWriteStream: sinon.stub(),
	startFileUpload: sinon.stub(),
	updateProgress: sinon.stub(),
};

class MockImporter {
	startFileUpload = stubs.startFileUpload;

	updateProgress = stubs.updateProgress;
}

class MockClientSafeError extends Error {
	constructor(
		public code: string,
		message: string,
	) {
		super(message);
	}
}

let executeUploadImportFile: typeof UploadImportFileModule.executeUploadImportFile;

describe('executeUploadImportFile', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: { Import: { newOperation: stubs.newOperation }, ClientSafeError: MockClientSafeError },
		});
		mock.module('../../lib/import', { exports: { Importers: { get: stubs.importersGet } } });
		mock.module('../../lib/import/startup/store', {
			exports: { RocketChatImportFileInstance: { createWriteStream: stubs.createWriteStream } },
		});
		mock.module('../../lib/media/file', {
			exports: { RocketChatFile: { bufferToStream: (buffer: Buffer) => Readable.from([buffer]) } },
		});
		// The module must load after the mocks above are registered
		({ executeUploadImportFile } = await import('./uploadImportFile'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		Object.values(stubs).forEach((stub) => stub.reset());

		const writeStream = new Writable({
			write(_chunk, _encoding, callback) {
				callback();
			},
		});
		writeStream.on('finish', () => writeStream.emit('end'));

		stubs.newOperation.resolves({ _id: 'operation-id' });
		stubs.importersGet.returns({ key: 'csv', name: 'CSV', importer: MockImporter });
		stubs.createWriteStream.returns(writeStream);
		stubs.startFileUpload.resolves();
		stubs.updateProgress.resolves();
	});

	['../../outside.zip', '../../../../outside.zip', 'nested/users.zip', 'user name.zip'].forEach((fileName) => {
		it(`rejects the file name "${fileName}" without storing it or discarding the current import operation`, async () => {
			await expect(executeUploadImportFile('user-id', 'ZGF0YQ==', 'application/zip', fileName, 'csv')).to.be.rejectedWith(/error-invalid/);

			sinon.assert.notCalled(stubs.newOperation);
			sinon.assert.notCalled(stubs.startFileUpload);
			sinon.assert.notCalled(stubs.createWriteStream);
		});
	});

	it('stores a valid file name on the operation and in the import file store', async () => {
		await executeUploadImportFile('user-id', 'ZGF0YQ==', 'application/zip', 'users.zip', 'csv');

		sinon.assert.calledOnce(stubs.newOperation);
		const [storedName, contentType] = stubs.startFileUpload.firstCall.args;
		expect(storedName).to.match(/^\d+_user-id_users\.zip$/);
		expect(contentType).to.equal('application/zip');
		sinon.assert.calledOnceWithExactly(stubs.createWriteStream, storedName);
		sinon.assert.calledWith(stubs.updateProgress, 'importer_file_loaded');
	});
});
