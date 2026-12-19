import { before, beforeEach, describe, it, mock } from 'node:test';

import { ClientSafeError } from '@rocket.chat/core-services';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();

const Uploads = { findOneByIdAndUserIdAndRoomId: sandbox.stub(), confirmTemporaryFile: sandbox.stub() };
const Messages = { getMessageByFileIdAndUsername: sandbox.stub() };
const sendFileMessage = sandbox.stub();
const settingsGet = sandbox.stub();

let postUploadAsMessage: typeof import('./postUploadAsMessage').postUploadAsMessage;

before(async () => {
	mock.module('@rocket.chat/core-services', { exports: { ClientSafeError } });
	mock.module('../../../meteor-methods/messages/sendFileMessage', { exports: { sendFileMessage } });
	mock.module('../../../settings', { exports: { settings: { get: settingsGet } } });
	mock.module('../../cloud/license/airGappedRestrictionsWrapper', {
		exports: { applyAirGappedRestrictionsValidation: <T>(fn: () => Promise<T>) => fn() },
	});
	({ postUploadAsMessage } = await import('./postUploadAsMessage'));
});

const USER_ID = 'user-id';
const ROOM_ID = 'room-id';
const FILE_ID = 'file-id';

describe('postUploadAsMessage', () => {
	before(() => {
		mockModel('Uploads', Uploads);
		mockModel('Messages', Messages);
	});

	beforeEach(() => {
		sandbox.reset();

		Uploads.findOneByIdAndUserIdAndRoomId.resolves({ _id: FILE_ID, name: 'notes.md', type: 'text/markdown', size: 7 });
		Uploads.confirmTemporaryFile.resolves();
		Messages.getMessageByFileIdAndUsername.resolves({ _id: 'message-id' });
		sendFileMessage.resolves();
		settingsGet.withArgs('Message_MaxAllowedSize').returns(10);
	});

	it('should post the upload with its description and keep it, resolving to the message', async () => {
		const message = await postUploadAsMessage(USER_ID, ROOM_ID, FILE_ID, { description: 'notes', msg: 'hello', tmid: 'thread-id' });

		expect(message).to.deep.equal({ _id: 'message-id' });
		expect(Uploads.findOneByIdAndUserIdAndRoomId.calledOnceWithExactly(FILE_ID, USER_ID, ROOM_ID)).to.be.equal(true);
		expect(sendFileMessage.calledOnce).to.be.equal(true);
		expect(sendFileMessage.firstCall.args).to.deep.equal([
			USER_ID,
			{
				roomId: ROOM_ID,
				file: { _id: FILE_ID, name: 'notes.md', type: 'text/markdown', size: 7, description: 'notes' },
				msgData: { msg: 'hello', tmid: 'thread-id' },
			},
		]);
		expect(Uploads.confirmTemporaryFile.calledOnceWithExactly(FILE_ID, USER_ID)).to.be.equal(true);
		expect(sendFileMessage.calledBefore(Uploads.confirmTemporaryFile)).to.be.equal(true);
	});

	it('should rename the file and set its encrypted content when asked, outside the message data', async () => {
		const fileContent = { algorithm: 'rc.v1.aes-sha2', ciphertext: 'secret' } as const;

		await postUploadAsMessage(USER_ID, ROOM_ID, FILE_ID, { fileName: 'renamed.md', fileContent });

		const [, { file, msgData }] = sendFileMessage.firstCall.args;
		expect(file).to.include({ name: 'renamed.md' });
		expect(file.content).to.deep.equal(fileContent);
		expect(msgData).to.deep.equal({});
	});

	it('should reject an upload that is not a temporary upload of the user in the room', async () => {
		Uploads.findOneByIdAndUserIdAndRoomId.resolves(null);

		await expect(postUploadAsMessage(USER_ID, ROOM_ID, FILE_ID, {})).to.be.rejectedWith('invalid-file');
		expect(sendFileMessage.called).to.be.equal(false);
		expect(Uploads.confirmTemporaryFile.called).to.be.equal(false);
	});

	it('should reject a description longer than the maximum message size', async () => {
		await expect(postUploadAsMessage(USER_ID, ROOM_ID, FILE_ID, { description: '12345678901' })).to.be.rejectedWith(
			'error-message-size-exceeded',
		);
		expect(sendFileMessage.called).to.be.equal(false);
	});

	it('should leave the upload temporary when posting fails', async () => {
		sendFileMessage.rejects(new ClientSafeError('error-invalid-arguments'));

		await expect(postUploadAsMessage(USER_ID, ROOM_ID, FILE_ID, { msg: 'hello' })).to.be.rejectedWith('error-invalid-arguments');
		expect(Uploads.confirmTemporaryFile.called).to.be.equal(false);
	});
});
