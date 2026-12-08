import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { buffer } from 'node:stream/consumers';
import { after, afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import type { IMessage, IUpload, IUser } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'expect';
import { ModuleMocker, spyOn } from 'jest-mock';
import type { SpiedFunction } from 'jest-mock';
import sharp from 'sharp';

import { requireFresh } from '../../../tests/mocks/utils/requireFresh';

const mocks = new ModuleMocker(globalThis);
const api = { broadcast: mocks.fn<(...args: unknown[]) => Promise<void>>() };

let UploadService: typeof import('./service').UploadService;
const canAccessRoomIdAsync = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const canDeleteMessageAsync = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const FileUpload = {
	getStore: mocks.fn<(name: 'Uploads' | 'Avatars') => unknown>(),
	getBuffer: mocks.fn<(...args: unknown[]) => Promise<unknown>>(),
};
const updateMessage = mocks.fn<(message: Partial<IMessage>, ...args: unknown[]) => Promise<unknown>>();
const setUserAvatar = mocks.fn<(...args: unknown[]) => Promise<unknown>>();
const UploadFS = { getTempFilePath: mocks.fn() };
const logError = mocks.fn();

const uploadsModel = { findAllByOriginalFileId: mocks.fn() };
const usersModel = { unsetAvatarData: mocks.fn() };

const uploadsStore = {
	insert: mocks.fn<(...args: unknown[]) => Promise<unknown>>(),
	deleteById: mocks.fn<(...args: unknown[]) => Promise<unknown>>(),
	_store: { getReadStream: mocks.fn<(...args: unknown[]) => Promise<Readable | undefined>>() },
};
const avatarsStore = { deleteByName: mocks.fn() };

const cursorOf = (ids: string[]) => ({
	map: (fn: (doc: { _id: string }) => string) => ({ toArray: async () => ids.map((_id) => fn({ _id })) }),
});

const user = { _id: 'u1', username: 'jane' } as IUser;
const uploadedAt = new Date('2026-09-01T10:00:00.000Z');

describe('UploadService', () => {
	before(() => {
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
				sendFileMessage: mocks.fn(),
				parseFileIntoMessageAttachments: mocks.fn(),
			},
		});
		mock.module('../../meteor-methods/omnichannel/sendFileLivechatMessage', { exports: { sendFileLivechatMessage: mocks.fn() } });
		mock.module('../../ufs', { exports: { UploadFS } });
		mockModel('Uploads', uploadsModel);
		mockModel('Users', usersModel);
		({ UploadService } = requireFresh<typeof import('./service')>(require, './service'));
	});
	after(() => mock.restoreAll());

	let service: InstanceType<typeof UploadService>;

	beforeEach(() => {
		mocks.resetAllMocks();
		FileUpload.getStore.mockImplementation((name) => ({ Uploads: uploadsStore, Avatars: avatarsStore })[name] as any);
		uploadsModel.findAllByOriginalFileId.mockReturnValue(cursorOf([]) as any);
		uploadsStore.deleteById.mockResolvedValue(undefined);
		service = new UploadService();
	});

	describe('canDeleteFile', () => {
		const file = { _id: 'f1', userId: 'u2', rid: 'r1', uploadedAt };

		it('answers with the message deletion check when the file has a message', async () => {
			const msg = { _id: 'm1', rid: 'r1' } as IMessage;

			canDeleteMessageAsync.mockResolvedValue(false);
			await expect(service.canDeleteFile(user, file, msg)).resolves.toBe(false);

			canDeleteMessageAsync.mockResolvedValue(true);
			await expect(service.canDeleteFile(user, file, msg)).resolves.toBe(true);

			expect(canDeleteMessageAsync).toHaveBeenCalledWith(user, msg);
			expect(canAccessRoomIdAsync).not.toHaveBeenCalled();
		});

		it('rejects an orphan file that has no owner or no room', async () => {
			await expect(service.canDeleteFile(user, { ...file, userId: undefined }, null)).resolves.toBe(false);
			await expect(service.canDeleteFile(user, { ...file, rid: undefined }, null)).resolves.toBe(false);

			expect(canDeleteMessageAsync).not.toHaveBeenCalled();
			expect(canAccessRoomIdAsync).not.toHaveBeenCalled();
		});

		it('answers with room access for an unconfirmed file owned by the requesting user', async () => {
			const unconfirmed = { ...file, userId: user._id, expiresAt: new Date() };

			canAccessRoomIdAsync.mockResolvedValue(false);
			await expect(service.canDeleteFile(user, unconfirmed, null)).resolves.toBe(false);

			canAccessRoomIdAsync.mockResolvedValue(true);
			await expect(service.canDeleteFile(user, unconfirmed, null)).resolves.toBe(true);

			expect(canAccessRoomIdAsync).toHaveBeenCalledWith('r1', 'u1');
			expect(canDeleteMessageAsync).not.toHaveBeenCalled();
		});

		it('runs the message deletion check over data built from a confirmed file of the requesting user', async () => {
			canDeleteMessageAsync.mockResolvedValue(true);

			await expect(service.canDeleteFile(user, { ...file, userId: user._id }, null)).resolves.toBe(true);

			expect(canDeleteMessageAsync).toHaveBeenCalledWith(user, { u: { _id: 'u1' }, ts: uploadedAt, rid: 'r1' });
			expect(canAccessRoomIdAsync).not.toHaveBeenCalled();
		});

		it('runs the message deletion check over an unconfirmed file owned by someone else', async () => {
			canDeleteMessageAsync.mockResolvedValue(true);

			await expect(service.canDeleteFile(user, { ...file, expiresAt: new Date() }, null)).resolves.toBe(true);

			expect(canDeleteMessageAsync).toHaveBeenCalledWith(user, { u: { _id: 'u2' }, ts: uploadedAt, rid: 'r1' });
			expect(canAccessRoomIdAsync).not.toHaveBeenCalled();
		});
	});

	describe('deleteFile', () => {
		it('deletes the original file before its derivatives and returns every id removed', async () => {
			uploadsModel.findAllByOriginalFileId.mockReturnValue(cursorOf(['thumb1', 'thumb2']) as any);

			await expect(service.deleteFile(user, 'f1', null)).resolves.toEqual({ deletedFiles: ['f1', 'thumb1', 'thumb2'] });

			expect(uploadsModel.findAllByOriginalFileId).toHaveBeenCalledWith('f1', { projection: { _id: 1 } });
			expect(uploadsStore.deleteById.mock.calls).toEqual([['f1'], ['thumb1'], ['thumb2']]);
		});

		it('updates the message before any file is deleted', async () => {
			uploadsModel.findAllByOriginalFileId.mockReturnValue(cursorOf(['thumb1']) as any);
			const msg = { _id: 'm1', rid: 'r1', files: [{ _id: 'f1', name: 'a' }] } as IMessage;

			await service.deleteFile(user, 'f1', msg);

			expect(updateMessage).toHaveBeenCalledTimes(1);
			expect(updateMessage.mock.invocationCallOrder[0]).toBeLessThan(uploadsStore.deleteById.mock.invocationCallOrder[0]);
			expect(updateMessage.mock.calls[0][0].files).toEqual([]);
		});

		it('logs a derivative that could not be deleted and removes the remaining ones', async () => {
			uploadsModel.findAllByOriginalFileId.mockReturnValue(cursorOf(['thumb1', 'thumb2']) as any);
			const err = new Error('storage is down');
			uploadsStore.deleteById.mockResolvedValueOnce(undefined).mockRejectedValueOnce(err).mockResolvedValueOnce(undefined);

			await expect(service.deleteFile(user, 'f1', null)).resolves.toEqual({ deletedFiles: ['f1', 'thumb2'] });

			expect(uploadsStore.deleteById).toHaveBeenCalledWith('thumb2');
			expect(logError).toHaveBeenCalledWith(expect.objectContaining({ fileId: 'thumb1', originalFileId: 'f1', err }));
		});

		it('propagates a failure to delete the original file and leaves its derivatives alone', async () => {
			uploadsModel.findAllByOriginalFileId.mockReturnValue(cursorOf(['thumb1']) as any);
			const err = new Error('storage is down');
			uploadsStore.deleteById.mockRejectedValueOnce(err);

			await expect(service.deleteFile(user, 'f1', null)).rejects.toBe(err);

			expect(uploadsStore.deleteById).toHaveBeenCalledTimes(1);
		});
	});

	describe('deleteFile message consistency', () => {
		const removedMarker = { type: 'removed-file', color: '#FD745E', text: '_File_removed_' };

		it('drops the removed files and replaces only their attachments', async () => {
			uploadsModel.findAllByOriginalFileId.mockReturnValue(cursorOf(['thumb1']) as any);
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

			expect(updateMessage.mock.calls).toContainEqual([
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

			expect(updateMessage.mock.calls[0][0].attachments).toEqual([removedMarker]);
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

			expect(updateMessage.mock.calls[0][0].file).toEqual({ _id: 'f3', name: 'kept.png', type: 'image/png' });
		});
	});

	describe('getFileBuffer', () => {
		it('returns the buffer held by the storage', async () => {
			const buffer = Buffer.from('a file');
			FileUpload.getBuffer.mockResolvedValue(buffer);

			await expect(service.getFileBuffer({ file: { _id: 'f1' } as IUpload })).resolves.toBe(buffer);
		});

		it('rejects when the storage answers with something that is not a buffer', async () => {
			FileUpload.getBuffer.mockResolvedValue('a file' as any);

			await expect(service.getFileBuffer({ file: { _id: 'f1' } as IUpload })).rejects.toThrow('Unknown error');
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
			uploadsStore._store.getReadStream.mockResolvedValue(undefined);

			await expect(service.streamUploadedFile({ file })).rejects.toThrow('error-file-not-found');
		});

		it('returns the stored stream untouched when resizing does not apply', async () => {
			const stream = Readable.from(image);
			uploadsStore._store.getReadStream.mockResolvedValue(stream);

			await expect(service.streamUploadedFile({ file })).resolves.toBe(stream);
			await expect(
				service.streamUploadedFile({ file: { ...file, type: 'text/plain' }, imageResizeOpts: { width: 10, height: 10 } }),
			).resolves.toBe(stream);

			expect(uploadsStore._store.getReadStream).toHaveBeenCalledWith('f1', file);
		});

		it('resizes an image into the requested box instead of cropping it', async () => {
			uploadsStore._store.getReadStream.mockResolvedValue(Readable.from(image));

			const resized = await buffer(await service.streamUploadedFile({ file, imageResizeOpts: { width: 32, height: 64 } }));

			const { width, height } = await sharp(resized).metadata();
			expect({ width, height }).toEqual({ width: 32, height: 64 });

			const [red, green, blue] = await sharp(resized).raw().toBuffer();
			expect([red, green, blue]).toEqual([0, 0, 0]);
		});

		it('hands a failure of the source stream to the transformation', async () => {
			const stream = new PassThrough();
			uploadsStore._store.getReadStream.mockResolvedValue(stream);

			const resized = await service.streamUploadedFile({ file, imageResizeOpts: { width: 32, height: 64 } });
			stream.destroy(new Error('read failed'));

			await expect(buffer(resized)).rejects.toThrow('read failed');
		});
	});

	describe('uploadFileFromStream', () => {
		const details = { name: 'a.png', type: 'image/png', rid: 'r1', userId: 'u1' };
		let tempDir: string;
		let tempFilePath: string;
		let streamParam: PassThrough;
		let createWriteStream: SpiedFunction<typeof fs.createWriteStream>;

		beforeEach(() => {
			tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'upload-service-spec-'));
			tempFilePath = path.join(tempDir, 'upload');
			UploadFS.getTempFilePath.mockReturnValue(tempFilePath);
			streamParam = new PassThrough();
			createWriteStream = spyOn(fs, 'createWriteStream');
		});

		afterEach(() => {
			createWriteStream.mockRestore();
			fs.rmSync(tempDir, { recursive: true, force: true });
		});

		it('stores the temporary file holding everything the incoming stream wrote', async () => {
			const stored = { _id: 'f1' } as IUpload;
			uploadsStore.insert.mockResolvedValue(stored);

			const upload = service.uploadFileFromStream({ streamParam, details } as any);
			streamParam.end('a file');

			await expect(upload).resolves.toBe(stored);
			expect(uploadsStore.insert).toHaveBeenCalledWith({ ...details, size: 6 }, tempFilePath);
			expect(fs.readFileSync(tempFilePath, 'utf8')).toBe('a file');
		});

		it('removes the temporary file when the incoming stream fails', async () => {
			const upload = service.uploadFileFromStream({ streamParam, details } as any);
			const err = new Error('client hung up');
			streamParam.write('half of');
			streamParam.destroy(err);

			await expect(upload).rejects.toBe(err);
			expect(uploadsStore.insert).not.toHaveBeenCalled();
			expect((createWriteStream.mock.results[0].value as fs.WriteStream).destroyed).toBe(true);
			expect(fs.existsSync(tempFilePath)).toBe(false);
		});

		it('rejects when the temporary file cannot be written', async () => {
			UploadFS.getTempFilePath.mockReturnValue(path.join(tempDir, 'missing', 'upload'));

			const upload = service.uploadFileFromStream({ streamParam, details } as any);
			streamParam.end('a file');

			await expect(upload).rejects.toThrow('ENOENT');
			expect(uploadsStore.insert).not.toHaveBeenCalled();
		});

		it('removes the temporary file when the storage refuses the upload', async () => {
			const err = new Error('quota exceeded');
			uploadsStore.insert.mockRejectedValue(err);

			const upload = service.uploadFileFromStream({ streamParam, details } as any);
			streamParam.end('a file');

			await expect(upload).rejects.toBe(err);
			expect(fs.existsSync(tempFilePath)).toBe(false);
		});
	});

	describe('avatars', () => {
		it('delegates an avatar upload with the user, buffer, content type and service', async () => {
			const buffer = Buffer.from('an avatar');

			await service.setUserAvatar(user, buffer, 'image/png', 'rest');

			expect(setUserAvatar).toHaveBeenCalledWith(user, buffer, 'image/png', 'rest');
		});

		it('rejects an avatar reset for a user without a username', async () => {
			await expect(service.resetUserAvatar({ _id: 'u1' } as IUser)).rejects.toThrow('Username is required to reset avatar');

			expect(avatarsStore.deleteByName).not.toHaveBeenCalled();
			expect(usersModel.unsetAvatarData).not.toHaveBeenCalled();
			expect(api.broadcast).not.toHaveBeenCalled();
		});

		it('removes the stored avatar, clears its data and announces the update', async () => {
			await service.resetUserAvatar(user);

			expect(FileUpload.getStore).toHaveBeenCalledWith('Avatars');
			expect(avatarsStore.deleteByName).toHaveBeenCalledWith('jane');
			expect(usersModel.unsetAvatarData).toHaveBeenCalledWith('u1');
			expect(api.broadcast).toHaveBeenCalledWith('user.avatarUpdate', { username: 'jane', avatarETag: undefined });
		});
	});
});
