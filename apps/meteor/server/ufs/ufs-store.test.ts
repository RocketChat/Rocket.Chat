import { PassThrough, Readable } from 'node:stream';
import { before, describe, it, mock } from 'node:test';

import type { IUpload } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import type { Store as UploadStore } from './ufs-store';

describe('Store.write', () => {
	let Store: typeof UploadStore;

	before(async () => {
		mock.restoreAll();
		mock.module('./index', { exports: { UploadFS: { getStore: sinon.stub(), addStore: sinon.stub(), generateEtag: () => 'etag' } } });
		({ Store } = await import('./ufs-store'));
		mock.restoreAll();
	});

	const writeFile = async (options?: { uploadedAt?: Date }) => {
		const updateOne = sinon.stub().resolves();
		const collection = { findOne: sinon.stub().resolves({ _id: 'file', uploadedAt: new Date(0) }), updateOne };
		const store = new Store({ name: 'Uploads', collection: collection as unknown as ReturnType<UploadStore['getCollection']> });
		sinon.stub(store, 'getWriteStream').resolves(new PassThrough());

		const { promise, resolve, reject } = Promise.withResolvers<IUpload>();
		await store.write(Readable.from(['data']), 'file', (err, file) => (file ? resolve(file) : reject(err)), options);
		const file = await promise;
		expect(updateOne.firstCall.args[1].$set.uploadedAt).to.deep.equal(file.uploadedAt);
		return file.uploadedAt;
	};

	it('persists and returns the original timestamp on completion', async () => {
		const uploadedAt = new Date('2021-11-08T09:49:28Z');
		expect(await writeFile({ uploadedAt })).to.deep.equal(uploadedAt);
	});

	it('uses completion time for imports without a date and ordinary uploads', async () => {
		const start = Date.now();
		expect((await writeFile({ uploadedAt: undefined }))?.getTime()).to.be.within(start, Date.now());
		expect((await writeFile())?.getTime()).to.be.within(start, Date.now());
	});
});
