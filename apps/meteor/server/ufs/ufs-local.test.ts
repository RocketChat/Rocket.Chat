import fs from 'node:fs';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';
import { join } from 'node:path';
import { promises as fsPromises } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';

import { expect } from 'chai';
import sinon from 'sinon';
import type { SinonStub } from 'sinon';

// import { Config } from './ufs-config';
// import { UploadFS } from './ufs';
import type { LocalStore as LocalStoreClass } from './ufs-local';

const fakeCollection = {
	removeById: sinon.stub(),
	findOne: sinon.stub(),
};

let tmpDir: string;
let storeDir: string;
let LocalStore: typeof LocalStoreClass;

async function waitForDir(dir: string, timeoutMs = 1000) {
	const start = Date.now();

	while (Date.now() - start < timeoutMs) {
		try {
			const stat = await fsPromises.stat(dir);
			if (stat.isDirectory()) return;
		} catch {
			// not ready yet
		}

		await new Promise((r) => setTimeout(r, 10));
	}

	throw new Error(`Directory ${dir} was not created within ${timeoutMs}ms`);
}

describe('LocalStore', () => {
	before(async () => {
		mock.module('./ufs-store', { exports: { Store: Object } });
		const { UploadFS } = await import('./ufs');
		mock.restoreAll();

		mock.module('./index', { exports: { UploadFS } });
		({ LocalStore } = await import('./ufs-local'));

		tmpDir = await fsPromises.mkdtemp(join(tmpdir(), 'ufs-local-'));
		storeDir = join(tmpDir, 'store');
	});

	let store: LocalStoreClass;
	let unlinkStub: SinonStub;

	before(() => {
		fakeCollection.removeById.resolves();
		fakeCollection.findOne.resolves({ _id: 'test', name: 'file.txt' });
		store = new LocalStore({ name: 'test', collection: fakeCollection as any, path: storeDir });
	});

	beforeEach(() => {
		unlinkStub = sinon.stub(fs.promises, 'unlink').resolves();
		fakeCollection.removeById.resetHistory();
		fakeCollection.findOne.resetHistory();
	});

	afterEach(() => {
		unlinkStub.restore();
	});

	after(async () => {
		await fsPromises.rm(tmpDir, { recursive: true, force: true });
	});

	it('should not throw if file does not exist (ENOENT)', async () => {
		unlinkStub.rejects(Object.assign(new Error('not found'), { code: 'ENOENT' }));
		await expect(store.delete('test')).to.be.fulfilled;
		// unlink is called twice: once for the temp file, once for the actual file
		expect(unlinkStub.calledTwice).to.be.true;
	});

	it('should throw if unlink fails with non-ENOENT error', async () => {
		unlinkStub.rejects(Object.assign(new Error('fail'), { code: 'EACCES' }));
		await expect(store.delete('test')).to.be.rejectedWith('fail');
	});

	it('should call findOne to get file info', async () => {
		await store.delete('test');
		expect(fakeCollection.findOne.calledWith('test')).to.be.true;
	});

	describe('file write permissions', () => {
		const fileId = `testfile-${randomUUID()}`;
		const file = { extension: 'txt' };

		it('writes uploaded files without execute bit (0644)', async () => {
			await waitForDir(storeDir);

			const filePath = await store.getFilePath(fileId, file);

			try {
				const writeStream = await store.getWriteStream(fileId, file);
				await new Promise<void>((resolve, reject) => {
					writeStream.on('error', reject);
					writeStream.on('finish', resolve);
					writeStream.end(Buffer.from('hello'));
				});

				const stat = await fsPromises.stat(filePath);
				const expected = 0o644 & ~process.umask();
				const actual = stat.mode & 0o777;

				if (process.platform !== 'win32') {
					expect(actual).to.equal(expected);
				}

				expect(actual & 0o111).to.equal(0);
			} finally {
				await fsPromises.rm(filePath, { force: true });
			}
		});

		it('creates the store directory with execute bit for traversal (0744)', async () => {
			await waitForDir(storeDir);

			const stat = await fsPromises.stat(storeDir);
			const expected = 0o744 & ~process.umask();
			const actual = stat.mode & 0o777;

			if (process.platform !== 'win32') {
				expect(actual).to.equal(expected);
			}

			expect(actual & 0o100).to.not.equal(0);
		});
	});
});
