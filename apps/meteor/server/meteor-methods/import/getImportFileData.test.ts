import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';
import sinon from 'sinon';

import type * as GetImportFileDataModule from './getImportFileData';

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'import-file-data-'));
const storePath = path.join(tmpRoot, 'store');
const outsideFolder = path.join(tmpRoot, 'server-folder');

const stubs = {
	findLastImport: sinon.stub(),
	importersGet: sinon.stub(),
	prepareUsingLocalFile: sinon.stub(),
	buildSelection: sinon.stub(),
};

class MockImporter {
	progress = { step: 'importer_uploading' };

	prepareUsingLocalFile = stubs.prepareUsingLocalFile;

	buildSelection = stubs.buildSelection;

	constructor(
		_info: unknown,
		public importRecord: { file?: string },
	) {}
}

class MockClientSafeError extends Error {
	constructor(
		public code: string,
		message: string,
	) {
		super(message);
	}
}

let executeGetImportFileData: typeof GetImportFileDataModule.executeGetImportFileData;

describe('executeGetImportFileData', () => {
	before(async () => {
		fs.mkdirSync(storePath, { recursive: true });
		fs.mkdirSync(outsideFolder, { recursive: true });
		fs.writeFileSync(path.join(tmpRoot, 'secret.txt'), 'secret');
		fs.writeFileSync(path.join(storePath, '20261111_user-id_users.zip'), 'zip');

		mock.module('@rocket.chat/core-services', { exports: { ClientSafeError: MockClientSafeError } });
		mock.module('@rocket.chat/models', { exports: { Imports: { findLastImport: stubs.findLastImport } } });
		mock.module('../../lib/import', { exports: { Importers: { get: stubs.importersGet } } });
		mock.module('../../lib/import/startup/store', { exports: { RocketChatImportFileInstance: { absolutePath: storePath } } });
		// The module must load after the mocks above are registered
		({ executeGetImportFileData } = await import('./getImportFileData'));
	});

	after(() => {
		mock.restoreAll();
		fs.rmSync(tmpRoot, { recursive: true, force: true });
	});

	beforeEach(() => {
		Object.values(stubs).forEach((stub) => stub.reset());

		stubs.importersGet.returns({ key: 'csv', name: 'CSV', importer: MockImporter });
		stubs.prepareUsingLocalFile.resolves();
		stubs.buildSelection.resolves({ users: [], channels: [] });
	});

	const withStoredFile = (file: string) => stubs.findLastImport.resolves({ importerKey: 'csv', file });

	it('reads a file stored under the import file store', async () => {
		withStoredFile('20261111_user-id_users.zip');

		await executeGetImportFileData();

		sinon.assert.calledOnceWithExactly(stubs.prepareUsingLocalFile, path.join(storePath, '20261111_user-id_users.zip'));
	});

	it('reads a server folder stored by its absolute path', async () => {
		withStoredFile(outsideFolder);

		await executeGetImportFileData();

		sinon.assert.calledOnceWithExactly(stubs.prepareUsingLocalFile, outsideFolder);
	});

	[
		// the "<date>_<userId>_" prefix is consumed by the first ".." segment
		'20261111_user-id_../../../secret.txt',
		'20261111_user-id_../../../../outside.zip',
		'20261111_user-id_../../../store-evil/users.zip',
		'20261111_user-id_../..',
	].forEach((file) => {
		it(`refuses a stored name that leaves the import file store: ${file}`, async () => {
			withStoredFile(file);

			await expect(executeGetImportFileData()).to.be.rejectedWith('Invalid import file name');

			sinon.assert.notCalled(stubs.prepareUsingLocalFile);
		});
	});
});
