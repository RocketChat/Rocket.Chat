import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

const findOneByIdAndUserIdAndRoomId = sinon.stub();
const updateFileMetadata = sinon.stub().resolves();
const getPath = sinon.stub().returns('/path/to/file.txt');
const isImagePreviewSupported = sinon.stub().returns(false);
const getFileExtension = sinon.stub().returns('txt');

const executeSendMessage = sinon.stub().resolves({});

let parseFileIntoMessageAttachments: (typeof import('./sendFileMessage'))['parseFileIntoMessageAttachments'];
let sendFileMessage: (typeof import('./sendFileMessage'))['sendFileMessage'];

describe('sendFileMessage', () => {
	before(() => {
		mock.module('../../lib/media/file-upload/lib/FileUpload', { exports: { FileUpload: { getPath } } });
		mock.module('../../lib/media/file-upload/isImagePreviewSupported', { exports: { isImagePreviewSupported } });
		mock.module('../../../lib/utils/getFileExtension', { exports: { getFileExtension } });
		mock.module('../../lib/callbacks', { exports: { callbacks: { runAsync: sinon.stub() } } });
		mock.module('../../lib/logger/system', { exports: { SystemLogger: { error: sinon.stub() } } });
		mock.module('../../lib/authorization/canAccessRoom', { exports: { canAccessRoomAsync: sinon.stub().resolves(true) } });
		mock.module('./sendMessage', { exports: { executeSendMessage } });
		delete require.cache[require.resolve('./sendFileMessage')];
		// oxlint-disable-next-line @typescript-eslint/no-require-imports
		({ parseFileIntoMessageAttachments, sendFileMessage } = require('./sendFileMessage'));
		mockModel('Uploads', { findOneByIdAndUserIdAndRoomId, updateFileMetadata });
		mockModel('Rooms', { findOneById: sinon.stub().resolves({ _id: 'room123' }) });
		mockModel('Users', { findOneById: sinon.stub().resolves({ _id: 'user123' }) });
	});

	after(() => mock.restoreAll());

	describe('sendFileMessage - Mass Assignment & Type Pollution Prevention', () => {
		const mockUser = { _id: 'user123' };
		const roomId = 'room123';

		beforeEach(() => {
			findOneByIdAndUserIdAndRoomId.reset();
			updateFileMetadata.reset();

			findOneByIdAndUserIdAndRoomId.resolves({ _id: 'file123' });
		});

		it('should filter out invalid types, nulls, and malicious fields before updating the database', async () => {
			const maliciousFilePayload = {
				_id: 'file123',
				name: null, // invalid type, must be ignored
				type: 'text/plain',
				size: 1024,
				description: 12345, // invalid type, must be ignored
				typeGroup: 'image', // only valid field
				content: null, // invalid type, must be ignored
				maliciousRoleAssignment: 'admin', // mass assignment, must be ignored
				$set: { bypassSecurity: true }, // mongo injection, must be ignored
			};

			await parseFileIntoMessageAttachments(maliciousFilePayload as any, roomId, mockUser as any);

			expect(updateFileMetadata.calledOnce).to.equal(true);

			const [fileId, userId, safeMetadata] = updateFileMetadata.getCall(0).args;

			expect(fileId).to.equal('file123');
			expect(userId).to.equal('user123');

			expect(safeMetadata).to.deep.equal({
				typeGroup: 'image',
			});
		});

		it('should pass valid fields correctly to the database', async () => {
			const validFilePayload = {
				_id: 'file123',
				name: 'picture.jpg',
				type: 'image/jpeg',
				size: 2048,
				description: 'Description',
				typeGroup: 'image',
				content: {
					algorithm: 'rc.v1.aes-sha2',
					ciphertext: 'test',
				},
			};

			await parseFileIntoMessageAttachments(validFilePayload as any, roomId, mockUser as any);

			expect(updateFileMetadata.calledOnce).to.equal(true);

			const [, , safeMetadata] = updateFileMetadata.getCall(0).args;

			expect(safeMetadata).to.deep.equal({
				name: 'picture.jpg',
				description: 'Description',
				typeGroup: 'image',
				content: {
					algorithm: 'rc.v1.aes-sha2',
					ciphertext: 'test',
				},
			});
		});
	});

	describe('sendFileMessage - msgData validation', () => {
		const file = { _id: 'file123', name: 'file.txt', type: 'text/plain', size: 10 };

		beforeEach(() => {
			executeSendMessage.resetHistory();
			findOneByIdAndUserIdAndRoomId.resolves({ _id: 'file123' });
		});

		it('should send the message when msgData only has allowed fields', async () => {
			await sendFileMessage('user123', {
				roomId: 'room123',
				file,
				msgData: { msg: 'hi', groupable: true, content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'x' } },
			});

			expect(executeSendMessage.calledOnce).to.equal(true);
		});

		it('should pass tshow to the message of a thread reply', async () => {
			await sendFileMessage('user123', { roomId: 'room123', file, msgData: { msg: 'hi', tmid: 'thread123', tshow: true } });

			expect(executeSendMessage.calledOnce).to.equal(true);
			expect(executeSendMessage.firstCall.args[1]).to.include({ tmid: 'thread123', tshow: true });
		});

		it('should leave tshow out of the message when msgData has none', async () => {
			await sendFileMessage('user123', { roomId: 'room123', file, msgData: { msg: 'hi', tmid: 'thread123' } });

			expect(executeSendMessage.calledOnce).to.equal(true);
			expect(executeSendMessage.firstCall.args[1]).to.include({ tmid: 'thread123' });
			expect(executeSendMessage.firstCall.args[1]).to.not.have.property('tshow');
		});

		[
			{ u: { _id: 'other' } },
			{ msg: {} },
			{ groupable: 'yes' },
			{ content: { algorithm: 'a' } },
			{ content: null },
			{ tmid: 'thread123', tshow: 'yes' },
		].forEach((msgData) => {
			it(`should reject msgData ${JSON.stringify(msgData)}`, async () => {
				await expect(sendFileMessage('user123', { roomId: 'room123', file, msgData })).to.be.rejectedWith('Invalid arguments');
				expect(executeSendMessage.called).to.equal(false);
			});
		});
	});
});
