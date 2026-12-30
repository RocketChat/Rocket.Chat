import { once } from 'node:events';
import { PassThrough } from 'node:stream';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IUpload } from '@rocket.chat/core-typings';
import { mockDatabase } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import type { GridFSStore } from './ufs-gridfs';

describe('GridFSStore', () => {
	let download: PassThrough & { abort: sinon.SinonSpy };
	const openDownloadStream = sinon.stub();
	let store: GridFSStore;

	before(async () => {
		mockDatabase({});
		mock.module('mongodb', {
			exports: {
				GridFSBucket: class {
					openDownloadStream = openDownloadStream;
				},
			},
		});
		mock.module('./ufs-store', { exports: { Store: Object } });

		const { GridFSStore } = await import('./ufs-gridfs');
		store = new GridFSStore({ name: 'test', collectionName: 'test', chunkSize: 1024 });
	});

	beforeEach(() => {
		download = Object.assign(new PassThrough(), { abort: sinon.spy() });
		openDownloadStream.reset();
		openDownloadStream.returns(download);
	});

	after(() => mock.restoreAll());

	it('should abort the download when it is closed before the end', async () => {
		const rs = await store.getReadStream('file', {} as IUpload);
		rs.destroy();
		await once(rs, 'close');

		expect(download.abort.calledOnce).to.be.true;
	});

	it('should convert inclusive end: 0 (bytes=0-0) to exclusive end: 1 for GridFSBucket', async () => {
		await store.getReadStream('file', {} as IUpload, { start: 0, end: 0 });

		expect(openDownloadStream.calledOnceWithExactly('file', { start: 0, end: 1 })).to.be.true;
	});

	it('should convert non-zero inclusive end offsets and preserve undefined options', async () => {
		await store.getReadStream('file', {} as IUpload, { start: 10, end: 20 });
		await store.getReadStream('file', {} as IUpload);

		expect(openDownloadStream.firstCall.args[1]).to.deep.equal({ start: 10, end: 21 });
		expect(openDownloadStream.secondCall.args[1]).to.deep.equal({});
	});
});
