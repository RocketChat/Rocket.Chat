import { before, beforeEach, describe, it, mock } from 'node:test';

import type { IUpload } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import type { McpLocalTool, McpToolResult } from './fileTools';

const callRestEndpoint = sinon.stub();
const canAccessRoomIdAsync = sinon.stub();
const getBuffer = sinon.stub();
const findOneById = sinon.stub();

const auth = { userId: 'user-id', authToken: 'token' };

let sendFile: McpLocalTool;
let readFile: McpLocalTool;

before(async () => {
	mock.module('./dispatch', { exports: { callRestEndpoint } });
	mock.module('../../../../server/lib/authorization/canAccessRoom', { exports: { canAccessRoomIdAsync } });
	mock.module('../../../../server/lib/media/file-upload', { exports: { FileUpload: { getBuffer } } });
	mock.module('../../../../server/settings/cached', { exports: { settings: { get: () => 'https://chat.example.com' } } });

	const { FILE_TOOLS } = await import('./fileTools');
	[sendFile, readFile] = FILE_TOOLS;
});

const errorOf = (result: McpToolResult) => {
	expect(result.isError).to.be.true;
	const [block] = result.content;
	return block.type === 'text' ? JSON.parse(block.text) : undefined;
};

describe('send_file', () => {
	beforeEach(() => {
		callRestEndpoint.reset();
		callRestEndpoint.onFirstCall().resolves({ ok: true, status: 200, body: { file: { _id: 'file-id' }, success: true } });
		callRestEndpoint.onSecondCall().resolves({ ok: true, status: 200, body: { message: { _id: 'message-id' }, success: true } });
	});

	it('should upload the file as multipart, then post it with the message', async () => {
		const result = await sendFile.call(
			{ rid: 'room-id', fileName: 'docs/notes.md', content: '# Notes', encoding: 'utf8', msg: 'see the notes', tmid: 'thread-id' },
			{ auth, clientIp: '192.0.2.1' },
		);

		expect(result).to.deep.equal({
			content: [{ type: 'text', text: JSON.stringify({ message: { _id: 'message-id' }, success: true }) }],
			isError: false,
		});

		const [upload, uploadAuth, clientIp] = callRestEndpoint.firstCall.args;
		expect(upload).to.include({ method: 'POST', path: '/api/v1/rooms.media/room-id' });
		expect(uploadAuth).to.equal(auth);
		expect(clientIp).to.equal('192.0.2.1');
		const file = (upload.body as FormData).get('file') as File;
		expect(file.name).to.equal('notes.md');
		expect(file.type).to.equal('text/markdown');
		expect(await file.text()).to.equal('# Notes');

		expect(callRestEndpoint.secondCall.args[0]).to.deep.equal({
			method: 'POST',
			path: '/api/v1/rooms.mediaConfirm/room-id/file-id',
			body: { msg: 'see the notes', tmid: 'thread-id' },
		});
	});

	it('should decode base64 content and keep the given media type', async () => {
		await sendFile.call(
			{ rid: 'room-id', fileName: 'logo', content: Buffer.from('png!').toString('base64'), mimeType: 'image/png' },
			{ auth },
		);

		const file = (callRestEndpoint.firstCall.args[0].body as FormData).get('file') as File;
		expect(file.type).to.equal('image/png');
		expect(await file.text()).to.equal('png!');
	});

	it('should return the upload error and not post a message when the upload fails', async () => {
		callRestEndpoint.onFirstCall().resolves({ ok: false, status: 400, body: { success: false, errorType: 'error-invalid-file-type' } });

		const result = await sendFile.call({ rid: 'room-id', fileName: 'a.svg', content: 'PHN2Zz4=' }, { auth });

		expect(errorOf(result)).to.deep.equal({ success: false, errorType: 'error-invalid-file-type' });
		expect(callRestEndpoint.calledOnce).to.be.true;
	});

	it('should reject a file over 10 MiB without uploading it', async () => {
		const result = await sendFile.call(
			{ rid: 'room-id', fileName: 'big.txt', content: 'a'.repeat(10 * 1024 * 1024 + 1), encoding: 'utf8' },
			{ auth },
		);

		expect(errorOf(result)).to.have.property('errorType', 'error-file-too-large');
		expect(callRestEndpoint.called).to.be.false;
	});

	it('should reject content that is not valid base64', async () => {
		const result = await sendFile.call({ rid: 'room-id', fileName: 'notes.md', content: '# Notes' }, { auth });

		expect(errorOf(result)).to.have.property('errorType', 'error-invalid-params');
		expect(callRestEndpoint.called).to.be.false;
	});

	['docs/', '..'].forEach((fileName) => {
		it(`should reject the fileName "${fileName}"`, async () => {
			const result = await sendFile.call({ rid: 'room-id', fileName, content: 'eA==' }, { auth });

			expect(errorOf(result)).to.include({ errorType: 'error-invalid-params', error: '`fileName` does not name a file.' });
		});
	});

	it('should reject arguments the schema does not allow', async () => {
		const result = await sendFile.call({ rid: 'room-id', fileName: 'a.txt' }, { auth });

		expect(errorOf(result)).to.have.property('errorType', 'error-invalid-params');
		expect(callRestEndpoint.called).to.be.false;
	});
});

describe('read_file', () => {
	const upload = (fields: Partial<IUpload> = {}): IUpload =>
		({
			_id: 'file-id',
			name: 'notes.md',
			type: 'text/markdown',
			size: 7,
			rid: 'room-id',
			complete: true,
			userId: 'other-id',
			...fields,
		}) as IUpload;

	before(() => {
		mockModel('Uploads', { findOneById });
	});

	beforeEach(() => {
		findOneById.reset();
		canAccessRoomIdAsync.reset();
		canAccessRoomIdAsync.resolves(true);
		getBuffer.reset();
		getBuffer.resolves(Buffer.from('# Notes'));
	});

	it('should return a file of a room the user can access, and count it against the response budget', async () => {
		findOneById.resolves(upload());
		const consume = sinon.stub();

		const result = await readFile.call({ fileId: 'file-id' }, { auth, responseBudget: { consume } });

		expect(result.isError).to.be.false;
		expect(result.content[1]).to.deep.equal({ type: 'text', text: '# Notes' });
		expect(canAccessRoomIdAsync.calledWith('room-id', 'user-id')).to.be.true;
		expect(consume.calledWith(12)).to.be.true;
	});

	const notFound: [string, () => void][] = [
		['a file that does not exist', () => findOneById.resolves(null)],
		[
			'a file of a room the user cannot access',
			() => {
				findOneById.resolves(upload());
				canAccessRoomIdAsync.resolves(false);
			},
		],
		['a file still being uploaded', () => findOneById.resolves(upload({ complete: false }))],
		["another user's temporary upload", () => findOneById.resolves(upload({ expiresAt: new Date() }))],
	];

	notFound.forEach(([name, arrange]) => {
		it(`should report ${name} as not found, without reading it`, async () => {
			arrange();

			const result = await readFile.call({ fileId: 'file-id' }, { auth });

			expect(errorOf(result)).to.include({ errorType: 'error-file-not-found' });
			expect(getBuffer.called).to.be.false;
		});
	});

	it("should return the user's own temporary upload", async () => {
		findOneById.resolves(upload({ expiresAt: new Date(), userId: 'user-id' }));

		expect((await readFile.call({ fileId: 'file-id' }, { auth })).isError).to.be.false;
	});

	it('should reject an end-to-end encrypted file', async () => {
		findOneById.resolves(upload({ content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'x' } }));

		expect(errorOf(await readFile.call({ fileId: 'file-id' }, { auth }))).to.have.property('errorType', 'error-invalid-file');
		expect(getBuffer.called).to.be.false;
	});

	it('should reject a file over 3 MiB without reading it', async () => {
		findOneById.resolves(upload({ size: 3 * 1024 * 1024 + 1 }));

		expect(errorOf(await readFile.call({ fileId: 'file-id' }, { auth }))).to.have.property('errorType', 'error-file-too-large');
		expect(getBuffer.called).to.be.false;
	});
});
