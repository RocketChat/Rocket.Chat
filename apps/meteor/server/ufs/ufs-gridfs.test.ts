import { once } from 'node:events';
import { PassThrough } from 'node:stream';
import { after, before, describe, it, mock } from 'node:test';

import type { IUpload } from '@rocket.chat/core-typings';
import { mockDatabase } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import type { GridFSStore } from './ufs-gridfs';

describe('GridFSStore', () => {
	const download = Object.assign(new PassThrough(), { abort: sinon.spy() });
	let store: GridFSStore;

	before(async () => {
		mockDatabase({});
		mock.module('mongodb', {
			exports: {
				GridFSBucket: class {
					openDownloadStream = () => download;
				},
			},
		});
		mock.module('./ufs-store', { exports: { Store: Object } });

		const { GridFSStore } = await import('./ufs-gridfs');
		store = new GridFSStore({ name: 'test', collectionName: 'test', chunkSize: 1024 });
	});

	after(() => mock.restoreAll());

	it('should abort the download when it is closed before the end', async () => {
		const rs = await store.getReadStream('file', {} as IUpload);
		rs.destroy();
		await once(rs, 'close');

		expect(download.abort.calledOnce).to.be.true;
	});
});
