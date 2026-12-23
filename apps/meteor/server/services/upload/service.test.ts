import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IUpload, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sharp from 'sharp';
import sinon from 'sinon';

const sandbox = sinon.createSandbox();
const api = { broadcast: sinon.stub() };

let UploadService: typeof import('./service').UploadService;
const canAccessRoomIdAsync = sinon.stub();
const canDeleteMessageAsync = sinon.stub();
const FileUpload = {
	getStore: sinon.stub<['Uploads' | 'Avatars'], unknown>(),
	getStoreByName: sinon.stub<[string], unknown>(),
	getBuffer: sinon.stub(),
};
const updateMessage = sinon.stub();
const setUserAvatar = sinon.stub();
const UploadFS = { getTempFilePath: sinon.stub() };
const logError = sinon.stub();

const uploadsModel = { findAllByOriginalFileId: sinon.stub() };
const usersModel = { unsetAvatarData: sinon.stub() };

const uploadsStore = {
	insert: sinon.stub(),
	deleteById: sinon.stub(),
	_store: { getReadStream: sinon.stub() },
};
const avatarsStore = { insert: sinon.stub(), deleteByName: sinon.stub() };

const cursorOf = (ids: string[]) => ({
	map: (fn: (doc: { _id: string }) => string) => ({ toArray: async () => ids.map((_id) => fn({ _id })) }),
});

const user = { _id: 'u1', username: 'jane' } as IUser;
const uploadedAt = new Date('2026-09-01T10:00:00.000Z');

describe('UploadService', () => {
	before(async () => {
		mock.module('@rocket.chat/core-services', {
			exports: {
				api,
				ServiceClassInternal: class {},
			},
		});
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					error = logError;
				},
			},
		});
		mock.module('../../lib/media/file-upload', { exports: { FileUpload } });
		mock.module('../../lib/authorization/canAccessRoom', { exports: { canAccessRoomIdAsync } });
		mock.module('../../lib/authorization/canDeleteMessage', { exports: { canDeleteMessageAsync } });
		mock.module('../../lib/messages/updateMessage', { exports: { updateMessage } });
		mock.module('../../lib/users/setUserAvatar', { exports: { setUserAvatar } });
		mock.module('../../lib/i18n', { exports: { i18n: { t: (key: string) => key } } });
		mock.module('../../meteor-methods/messages/sendFileMessage', {
			exports: {
				sendFileMessage: sinon.stub(),
				parseFileIntoMessageAttachments: sinon.stub(),
			},
		});
		mock.module('../../meteor-methods/omnichannel/sendFileLivechatMessage', { exports: { sendFileLivechatMessage: sinon.stub() } });
		mock.module('../../ufs', { exports: { UploadFS } });
		mockModel('Uploads', uploadsModel);
		mockModel('Users', usersModel);
		({ UploadService } = await import('./service'));
	});
	after(() => mock.restoreAll());

	let service: InstanceType<typeof UploadService>;

	beforeEach(() => {
		[
			api.broadcast,
			canAccessRoomIdAsync,
			canDeleteMessageAsync,
			FileUpload.getStore,
			FileUpload.getStoreByName,
			FileUpload.getBuffer,
			updateMessage,
			setUserAvatar,
			UploadFS.getTempFilePath,
			logError,
			uploadsModel.findAllByOriginalFileId,
			usersModel.unsetAvatarData,
			uploadsStore.insert,
			uploadsStore.deleteById,
			uploadsStore._store.getReadStream,
			avatarsStore.insert,
			avatarsStore.deleteByName,
		].forEach((stub) => stub.reset());
		FileUpload.getStore.callsFake((name) => ({ Uploads: uploadsStore, Avatars: avatarsStore })[name] as any);
		uploadsModel.findAllByOriginalFileId.returns(cursorOf([]) as any);
		uploadsStore.deleteById.resolves(undefined);
		service = new UploadService();
	});

	it('expires unclaimed local Matrix ciphertext but not ordinary uploads', async () => {
		const details = { name: 'opaque.bin', type: 'application/octet-stream', rid: 'room', userId: 'u1', size: 2 };
		const upload = { details, userId: details.userId, buffer: Buffer.from([1, 2]) };
		await service.uploadFile(upload);
		await service.uploadFile({
			...upload,
			federation: {
				encrypted: true,
				serverName: 'rc1',
				mrid: '!room:rc1',
				mediaId: 'opaque',
				mxcUri: 'mxc://rc1/opaque',
			},
		});
		expect(uploadsStore.insert.firstCall.args[0]).not.to.have.property('expiresAt');
		expect(uploadsStore.insert.secondCall.args[0].expiresAt.getTime()).to.be.greaterThan(Date.now());
	});

	describe('canDeleteFile', () => {
		const file = { _id: 'f1', userId: 'u2', rid: 'r1', uploadedAt };

		it('answers with the message deletion check when the file has a message', async () => {
			const msg = { _id: 'm1', rid: 'r1' } as IMessage;

			canDeleteMessageAsync.resolves(false);
			await expect(service.canDeleteFile(user, file, msg)).to.eventually.equal(false);

			canDeleteMessageAsync.resolves(true);
			await expect(service.canDeleteFile(user, file, msg)).to.eventually.equal(true);

			sinon.assert.calledWithExactly(canDeleteMessageAsync, user, msg);
			expect(canAccessRoomIdAsync.called).to.be.false;
		});

		it('rejects an orphan file that has no owner or no room', async () => {
			await expect(service.canDeleteFile(user, { ...file, userId: undefined }, null)).to.eventually.equal(false);
			await expect(service.canDeleteFile(user, { ...file, rid: undefined }, null)).to.eventually.equal(false);

			expect(canDeleteMessageAsync.called).to.be.false;
			expect(canAccessRoomIdAsync.called).to.be.false;
		});

		it('answers with room access for an unconfirmed file owned by the requesting user', async () => {
			const unconfirmed = { ...file, userId: user._id, expiresAt: new Date() };

			canAccessRoomIdAsync.resolves(false);
			await expect(service.canDeleteFile(user, unconfirmed, null)).to.eventually.equal(false);

			canAccessRoomIdAsync.resolves(true);
			await expect(service.canDeleteFile(user, unconfirmed, null)).to.eventually.equal(true);

			sinon.assert.calledWithExactly(canAccessRoomIdAsync, 'r1', 'u1');
			expect(canDeleteMessageAsync.called).to.be.false;
		});

		it('runs the message deletion check over data built from a confirmed file of the requesting user', async () => {
			canDeleteMessageAsync.resolves(true);

			await expect(service.canDeleteFile(user, { ...file, userId: user._id }, null)).to.eventually.equal(true);

			sinon.assert.calledWithExactly(canDeleteMessageAsync, user, { u: { _id: 'u1' }, ts: uploadedAt, rid: 'r1' });
			expect(canAccessRoomIdAsync.called).to.be.false;
		});

		it('runs the message deletion check over an unconfirmed file owned by someone else', async () => {
			canDeleteMessageAsync.resolves(true);

			await expect(service.canDeleteFile(user, { ...file, expiresAt: new Date() }, null)).to.eventually.equal(true);

			sinon.assert.calledWithExactly(canDeleteMessageAsync, user, { u: { _id: 'u2' }, ts: uploadedAt, rid: 'r1' });
			expect(canAccessRoomIdAsync.called).to.be.false;
		});
	});

	describe('deleteFile', () => {
		it('deletes the original file before its derivatives and returns every id removed', async () => {
			uploadsModel.findAllByOriginalFileId.returns(cursorOf(['thumb1', 'thumb2']) as any);

			await expect(service.deleteFile(user, 'f1', null)).to.eventually.deep.equal({ deletedFiles: ['f1', 'thumb1', 'thumb2'] });

			sinon.assert.calledWithExactly(uploadsModel.findAllByOriginalFileId, 'f1', { projection: { _id: 1 } });
			expect(uploadsStore.deleteById.args).to.deep.equal([['f1'], ['thumb1'], ['thumb2']]);
		});

		it('updates the message before any file is deleted', async () => {
			uploadsModel.findAllByOriginalFileId.returns(cursorOf(['thumb1']) as any);
			const msg = { _id: 'm1', rid: 'r1', files: [{ _id: 'f1', name: 'a' }] } as IMessage;

			await service.deleteFile(user, 'f1', msg);

			expect(updateMessage.callCount).to.equal(1);
			expect(updateMessage.firstCall.calledBefore(uploadsStore.deleteById.firstCall)).to.be.true;
			expect(updateMessage.getCall(0).args[0].files).to.deep.equal([]);
		});

		it('logs a derivative that could not be deleted and removes the remaining ones', async () => {
			uploadsModel.findAllByOriginalFileId.returns(cursorOf(['thumb1', 'thumb2']) as any);
			const err = new Error('storage is down');
			uploadsStore.deleteById.onCall(1).rejects(err);

			await expect(service.deleteFile(user, 'f1', null)).to.eventually.deep.equal({ deletedFiles: ['f1', 'thumb2'] });

			sinon.assert.calledWithExactly(uploadsStore.deleteById, 'thumb2');
			sinon.assert.calledWithExactly(logError, sinon.match({ fileId: 'thumb1', originalFileId: 'f1', err }));
		});

		it('propagates a failure to delete the original file and leaves its derivatives alone', async () => {
			uploadsModel.findAllByOriginalFileId.returns(cursorOf(['thumb1']) as any);
			const err = new Error('storage is down');
			uploadsStore.deleteById.onFirstCall().rejects(err);

			await expect(service.deleteFile(user, 'f1', null)).to.be.rejectedWith(err);

			expect(uploadsStore.deleteById.callCount).to.equal(1);
		});
	});

	describe('deleteFile message consistency', () => {
		const removedMarker = { type: 'removed-file', color: '#FD745E', text: '_File_removed_' };

		it('drops the removed files and replaces only their attachments', async () => {
			uploadsModel.findAllByOriginalFileId.returns(cursorOf(['thumb1']) as any);
			const msg = {
				_id: 'm1',
				rid: 'r1',
				file: { _id: 'f1', name: 'removed.png', type: 'image/png' },
				files: [
					{ _id: 'f1', name: 'removed.png', type: 'image/png' },
					{ _id: 'f2', name: 'kept.png', type: 'image/png' },
				],
				attachments: [
					{ text: 'a quote' },
					{ type: 'file', fileId: 'f1', title: 'removed.png' },
					{ type: 'file', fileId: 'f2', title: 'kept.png' },
				],
			} as unknown as IMessage;

			await service.deleteFile(user, 'f1', msg);

			expect(updateMessage.args).to.deep.include([
				{
					...msg,
					files: [{ _id: 'f2', name: 'kept.png', type: 'image/png' }],
					attachments: [{ text: 'a quote' }, { ...removedMarker, fileId: 'f1' }, { type: 'file', fileId: 'f2', title: 'kept.png' }],
					file: { _id: 'f2', name: 'kept.png', type: 'image/png' },
				},
				user,
				msg,
			]);
		});

		it('replaces a legacy file attachment that carries no fileId', async () => {
			const msg = {
				_id: 'm1',
				rid: 'r1',
				attachments: [{ type: 'file', title: 'legacy.png' }],
			} as unknown as IMessage;

			await service.deleteFile(user, 'f1', msg);

			expect(updateMessage.getCall(0).args[0].attachments).to.deep.equal([removedMarker]);
		});

		it('keeps the primary file when it is not one of the removed ones', async () => {
			const msg = {
				_id: 'm1',
				rid: 'r1',
				file: { _id: 'f3', name: 'kept.png', type: 'image/png' },
				files: [
					{ _id: 'f2', name: 'other.png', type: 'image/png' },
					{ _id: 'f3', name: 'kept.png', type: 'image/png' },
				],
			} as unknown as IMessage;

			await service.deleteFile(user, 'f1', msg);

			expect(updateMessage.getCall(0).args[0].file).to.deep.equal({ _id: 'f3', name: 'kept.png', type: 'image/png' });
		});
	});

	describe('getFileBuffer', () => {
		it('returns the buffer held by the storage', async () => {
			const buffer = Buffer.from('a file');
			FileUpload.getBuffer.resolves(buffer);

			await expect(service.getFileBuffer({ file: { _id: 'f1' } as IUpload })).to.eventually.equal(buffer);
		});

		it('rejects when the storage answers with something that is not a buffer', async () => {
			FileUpload.getBuffer.resolves('a file' as any);

			await expect(service.getFileBuffer({ file: { _id: 'f1' } as IUpload })).to.be.rejectedWith('Unknown error');
		});
	});

	describe('streamUploadedFile', () => {
		const file = { _id: 'f1', type: 'image/png' } as IUpload;
		let image: Buffer;

		before(async () => {
			image = await sharp({ create: { width: 100, height: 50, channels: 3, background: 'red' } })
				.png()
				.toBuffer();
		});

		it('rejects when the storage has no readable stream for the file', async () => {
			uploadsStore._store.getReadStream.resolves(undefined);

			await expect(service.streamUploadedFile({ file })).to.be.rejectedWith('error-file-not-found');
		});

		it('returns the stored stream untouched when resizing does not apply', async () => {
			const stream = Readable.from(image);
			uploadsStore._store.getReadStream.resolves(stream);

			await expect(service.streamUploadedFile({ file })).to.eventually.equal(stream);
			await expect(
				service.streamUploadedFile({ file: { ...file, type: 'text/plain' }, imageResizeOpts: { width: 10, height: 10 } }),
			).to.eventually.equal(stream);

			sinon.assert.calledWithExactly(uploadsStore._store.getReadStream, 'f1', file);
		});

		it('resizes an image into the requested box instead of cropping it', async () => {
			uploadsStore._store.getReadStream.resolves(Readable.from(image));

			const resized = await buffer(await service.streamUploadedFile({ file, imageResizeOpts: { width: 32, height: 64 } }));

			const { width, height } = await sharp(resized).metadata();
			expect({ width, height }).to.deep.equal({ width: 32, height: 64 });

			const [red, green, blue] = await sharp(resized).raw().toBuffer();
			expect([red, green, blue]).to.deep.equal([0, 0, 0]);
		});

		it('hands a failure of the source stream to the transformation', async () => {
			const stream = new PassThrough();
			uploadsStore._store.getReadStream.resolves(stream);

			const resized = await service.streamUploadedFile({ file, imageResizeOpts: { width: 32, height: 64 } });
			stream.destroy(new Error('read failed'));

			await expect(buffer(resized)).to.be.rejectedWith('read failed');
		});
	});

	describe('uploadFileFromStream', () => {
		const details = { name: 'a.png', type: 'image/png', rid: 'r1', userId: 'u1' };
		let tempDir: string;
		let tempFilePath: string;
		let streamParam: PassThrough;
		let createWriteStream: sinon.SinonSpy;

		beforeEach(() => {
			tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-service-spec-'));
			tempFilePath = path.join(tempDir, 'upload');
			UploadFS.getTempFilePath.returns(tempFilePath);
			streamParam = new PassThrough();
			createWriteStream = sandbox.spy(fs, 'createWriteStream');
		});

		afterEach(() => {
			sandbox.restore();
			fs.rmSync(tempDir, { recursive: true, force: true });
		});

		it('stores the temporary file holding everything the incoming stream wrote', async () => {
			const stored = { _id: 'f1' } as IUpload;
			uploadsStore.insert.resolves(stored);

			const upload = service.uploadFileFromStream({ streamParam, details } as any);
			streamParam.end('a file');

			await expect(upload).to.eventually.equal(stored);
			sinon.assert.calledWithExactly(uploadsStore.insert, { ...details, size: 6 }, tempFilePath);
			expect(fs.readFileSync(tempFilePath, 'utf8')).to.equal('a file');
		});

		it('removes the temporary file when the incoming stream fails', async () => {
			const upload = service.uploadFileFromStream({ streamParam, details } as any);
			const err = new Error('client hung up');
			streamParam.write('half of');
			streamParam.destroy(err);

			await expect(upload).to.be.rejectedWith(err);
			expect(uploadsStore.insert.called).to.be.false;
			expect((createWriteStream.getCall(0).returnValue as fs.WriteStream).destroyed).to.equal(true);
			expect(fs.existsSync(tempFilePath)).to.equal(false);
		});

		it('rejects when the temporary file cannot be written', async () => {
			UploadFS.getTempFilePath.returns(path.join(tempDir, 'missing', 'upload'));

			const upload = service.uploadFileFromStream({ streamParam, details } as any);
			streamParam.end('a file');

			await expect(upload).to.be.rejectedWith('ENOENT');
			expect(uploadsStore.insert.called).to.be.false;
		});

		it('removes the temporary file when the storage refuses the upload', async () => {
			const err = new Error('quota exceeded');
			uploadsStore.insert.rejects(err);

			const upload = service.uploadFileFromStream({ streamParam, details } as any);
			streamParam.end('a file');

			await expect(upload).to.be.rejectedWith(err);
			expect(fs.existsSync(tempFilePath)).to.equal(false);
		});
	});

	describe('avatars', () => {
		it('delegates an avatar upload with the user, buffer, content type and service', async () => {
			const buffer = Buffer.from('an avatar');

			await service.setUserAvatar(user, buffer, 'image/png', 'rest');

			sinon.assert.calledWithExactly(setUserAvatar, user, buffer, 'image/png', 'rest');
		});

		it('rejects an avatar reset for a user without a username', async () => {
			await expect(service.resetUserAvatar({ _id: 'u1' } as IUser)).to.be.rejectedWith('Username is required to reset avatar');

			expect(avatarsStore.deleteByName.called).to.be.false;
			expect(usersModel.unsetAvatarData.called).to.be.false;
			expect(api.broadcast.called).to.be.false;
		});

		it('removes the stored avatar, clears its data and announces the update', async () => {
			await service.resetUserAvatar(user);

			sinon.assert.calledWithExactly(FileUpload.getStore, 'Avatars');
			sinon.assert.calledWithExactly(avatarsStore.deleteByName, 'jane');
			sinon.assert.calledWithExactly(usersModel.unsetAvatarData, 'u1');
			sinon.assert.calledWithExactly(api.broadcast, 'user.avatarUpdate', { username: 'jane', avatarETag: undefined });
		});

		it('stores a contact photo in the avatar store under its owner and contact', async () => {
			const buffer = Buffer.from('a contact photo');
			const avatar = { _id: 'a1', etag: 'etag1' };
			avatarsStore.insert.resolves(avatar);

			const stored = await service.insertContactAvatar({ userId: 'u1', contactId: 'c1', contentType: 'image/jpeg', buffer });

			sinon.assert.calledWithExactly(FileUpload.getStore, 'Avatars');
			sinon.assert.calledWithExactly(
				avatarsStore.insert,
				{ userId: 'u1', contactId: 'c1', type: 'image/jpeg', size: buffer.byteLength },
				buffer,
			);
			expect(stored).to.equal(avatar);
		});

		it('deletes a contact photo from the store it was saved in, even after the storage type changed', async () => {
			const savedIn = { delete: sinon.stub() };
			FileUpload.getStoreByName.returns(savedIn);

			await service.deleteContactAvatar({ _id: 'a1', store: 'GridFS:Avatars' });

			sinon.assert.calledWithExactly(FileUpload.getStoreByName, 'GridFS:Avatars');
			sinon.assert.calledWithExactly(savedIn.delete, 'a1');
			expect(FileUpload.getStore.called).to.be.false;
		});
	});
});
