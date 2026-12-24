import { before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const Uploads = { updateFileComplete: sandbox.stub() };
const insert = sandbox.stub();
const getStore = sandbox.stub();

let storeTemporaryUpload: typeof import('./storeTemporaryUpload').storeTemporaryUpload;

before(async () => {
	mock.module('./lib/FileUpload', { exports: { FileUpload: { getStore } } });
	({ storeTemporaryUpload } = await import('./storeTemporaryUpload'));
});

const details = { rid: 'room-id', userId: 'user-id', name: 'notes.md', type: 'text/markdown', size: 7 };

describe('storeTemporaryUpload', () => {
	before(() => {
		mockModel('Uploads', Uploads);
	});

	beforeEach(() => {
		sandbox.reset();

		getStore.withArgs('Uploads').returns({ insert });
		insert.callsFake(async (fileData: object) => ({ _id: 'file-id', ...fileData, complete: true }));
		Uploads.updateFileComplete.resolves();
	});

	it('should store the file in the uploads store as an upload that expires in 24 hours', async () => {
		const data = Buffer.from('# Notes');
		const startedAt = Date.now();

		const upload = await storeTemporaryUpload(details, data);

		const [fileData, storedData] = insert.firstCall.args;
		expect(fileData).to.include(details);
		expect(storedData).to.be.equal(data);
		const lifetimeHours = (fileData.expiresAt.getTime() - startedAt) / (60 * 60 * 1000);
		expect(lifetimeHours).to.be.within(23.99, 24.01);
		expect(upload).to.include({ _id: 'file-id', name: 'notes.md' });
	});

	it('should hand the store the path of a temporary file as it is', async () => {
		await storeTemporaryUpload(details, '/tmp/upload');

		expect(insert.firstCall.args[1]).to.be.equal('/tmp/upload');
	});

	it('should record the stored file as complete for the uploader', async () => {
		await storeTemporaryUpload(details, Buffer.from('# Notes'));

		expect(Uploads.updateFileComplete.calledOnce).to.be.equal(true);
		const [fileId, userId, file] = Uploads.updateFileComplete.firstCall.args;
		expect(fileId).to.be.equal('file-id');
		expect(userId).to.be.equal('user-id');
		expect(file).to.not.have.property('_id');
		expect(file).to.include({ name: 'notes.md', complete: true });
	});

	it('should record nothing when the store rejects the file', async () => {
		insert.rejects(new Error('error-invalid-file-type'));

		await expect(storeTemporaryUpload(details, Buffer.from('# Notes'))).to.be.rejectedWith('error-invalid-file-type');
		expect(Uploads.updateFileComplete.called).to.be.equal(false);
	});
});
