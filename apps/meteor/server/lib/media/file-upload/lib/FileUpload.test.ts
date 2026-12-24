import { rejects } from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { PassThrough, Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { createFakeMessageWithAttachment } from '../../../../../tests/mocks/data';

const fakeStorageModel = { findOneById: sinon.stub(), deleteFile: sinon.stub() };
const settingsStub = { watch: sinon.stub(), get: sinon.stub() };
const settingsGetMap = new Map();
const findMatrixMediaByRoomId = sinon.stub();
const messagesModelStub = {
	find: sinon.stub(),
};
const validateAndDecodeJWTStub = sinon.stub();
const systemLoggerStub = {
	error: sinon.stub(),
};
const roomCoordinatorStub = {
	getRoomDirectives: sinon.stub(),
};

let FileUpload: any;
let FileUploadClass: any;

describe('FileUpload', () => {
	before(async () => {
		mock.module('sharp', { exports: { default: sinon.stub() } });
		mock.module('stream-buffers', { exports: { default: sinon.stub() } });
		mock.module('@rocket.chat/tools', { exports: {} });
		mock.module('../../../i18n', { exports: { i18n: { t: (key: string) => key } } });
		mock.module('@rocket.chat/apps', { exports: { Apps: {} } });
		mock.module('../../../authorization/canAccessRoom', { exports: { canAccessRoomAsync: async () => true } });
		mock.module('../../../logger/system', { exports: { SystemLogger: systemLoggerStub } });
		mock.module('../../../rooms/roomCoordinator', { exports: { roomCoordinator: roomCoordinatorStub } });
		mock.module('../../../../ufs', { exports: {} });
		mock.module('../../../../ufs/ufs-methods', { exports: {} });
		mock.module('../../../../settings', { exports: { settings: settingsStub } });
		mock.module('../../../../../lib/mimeTypes', { exports: {} });
		mock.module('../../../utils/getURL', { exports: { getURL: sinon.stub() } });
		mock.module('../../../utils/lib/JWTHelper', {
			exports: { validateAndDecodeJWT: validateAndDecodeJWTStub, generateJWT: sinon.stub() },
		});
		mock.module('../../../utils/restrictions', { exports: { fileUploadIsValidContentType: () => true } });
		settingsStub.watch.callsFake((_name, notify) => notify('1024'));
		mock.module('../../../../api/lib/MultipartUploadHandler', { exports: {} });
		mock.module('@rocket.chat/account-utils', {
			exports: { hashLoginToken: sinon.stub().callsFake((token) => `hashed_${token}`) },
		});
		({ FileUpload, FileUploadClass } = await import('./FileUpload'));
	});

	after(() => mock.restoreAll());

	before(() => {
		mockModel('Messages', messagesModelStub);
		mockModel('Uploads', { findMatrixMediaByRoomId });
		new FileUploadClass({ name: 'fakeStorage:Uploads', model: fakeStorageModel, store: {} });
		settingsGetMap.set('FileUpload_Storage_Type', 'fakeStorage');
		settingsStub.get.callsFake((settingName) => settingsGetMap.get(settingName));
	});

	beforeEach(() => {
		messagesModelStub.find.reset();
		findMatrixMediaByRoomId.reset();
		findMatrixMediaByRoomId.returns([]);
		fakeStorageModel.findOneById.reset();
		fakeStorageModel.deleteFile.reset();
		validateAndDecodeJWTStub.reset();
		systemLoggerStub.error.reset();
		roomCoordinatorStub.getRoomDirectives.reset();
		settingsGetMap.clear();
		settingsGetMap.set('FileUpload_Storage_Type', 'fakeStorage');
	});

	it('should not remove any file if no room id is provided', async () => {
		expect(await FileUpload.removeFilesByRoomId()).to.be.undefined;

		expect(messagesModelStub.find.called).to.be.false;
		expect(fakeStorageModel.findOneById.called).to.be.false;
	});

	it('should not remove any file if an empty room id is provided', async () => {
		expect(await FileUpload.removeFilesByRoomId('')).to.be.undefined;

		expect(messagesModelStub.find.called).to.be.false;
		expect(fakeStorageModel.findOneById.called).to.be.false;
	});

	it('should not remove any file if an invalid room id is provided', async () => {
		messagesModelStub.find.returns([]);
		expect(await FileUpload.removeFilesByRoomId('invalid')).to.be.undefined;

		expect(messagesModelStub.find.called).to.be.true;
		expect(fakeStorageModel.findOneById.called).to.be.false;
	});

	it('should delete file from storage if message contains a single file', async () => {
		fakeStorageModel.findOneById.resolves({ _id: 'file-id', store: 'fakeStorage:Uploads' });

		const fakeMessage = createFakeMessageWithAttachment();
		messagesModelStub.find.returns([fakeMessage]);
		expect(await FileUpload.removeFilesByRoomId('invalid')).to.be.undefined;

		expect(messagesModelStub.find.called).to.be.true;
		expect(fakeStorageModel.findOneById.calledOnceWith(fakeMessage.files?.[0]._id)).to.be.true;
		expect(fakeStorageModel.deleteFile.calledOnceWith('file-id')).to.be.true;
	});

	it('should delete multiple files from storage if message contains many files (e.g. image and thumbnail)', async () => {
		fakeStorageModel.findOneById.callsFake((_id) => ({ _id, store: 'fakeStorage:Uploads' }));

		const fakeMessage = createFakeMessageWithAttachment({
			file: { _id: 'file-id', name: 'image', size: 100, type: 'image/png', format: 'png' },
			files: [
				{ _id: 'file-id', name: 'image', size: 100, type: 'image/png', format: 'png' },
				{ _id: 'thumbnail-id', name: 'thumbnail-image', size: 25, type: 'image/png', format: 'png' },
			],
		});
		messagesModelStub.find.returns([fakeMessage]);
		expect(await FileUpload.removeFilesByRoomId('invalid')).to.be.undefined;

		expect(messagesModelStub.find.called).to.be.true;
		expect(fakeStorageModel.findOneById.calledTwice).to.be.true;
		expect(fakeStorageModel.findOneById.calledWith('file-id')).to.be.true;
		expect(fakeStorageModel.findOneById.calledWith('thumbnail-id')).to.be.true;
		expect(fakeStorageModel.deleteFile.calledTwice).to.be.true;
		expect(fakeStorageModel.deleteFile.calledWith('file-id')).to.be.true;
		expect(fakeStorageModel.deleteFile.calledWith('thumbnail-id')).to.be.true;
	});

	it('should delete the file of old messages that have a single file and no files array', async () => {
		fakeStorageModel.findOneById.callsFake((_id) => ({ _id, store: 'fakeStorage:Uploads' }));
		messagesModelStub.find.returns([{ _id: 'old', file: { _id: 'old-file' } }]);

		await FileUpload.removeFilesByRoomId('rid');

		expect(messagesModelStub.find.firstCall.args[0].$or).to.deep.equal([
			{ 'file._id': { $exists: true } },
			{ 'files._id': { $exists: true } },
		]);
		expect(fakeStorageModel.deleteFile.calledOnceWith('old-file')).to.be.true;
	});

	describe('Matrix encrypted uploads', () => {
		it('erases encrypted media without a clear file in a room message, including abandoned uploads', async () => {
			messagesModelStub.find.returns([]);
			findMatrixMediaByRoomId.withArgs('room').returns([{ _id: 'bound', message_id: 'm' }, { _id: 'abandoned' }]);
			fakeStorageModel.findOneById.callsFake((_id) => ({ _id, store: 'fakeStorage:Uploads' }));
			await FileUpload.removeFilesByRoomId('room');
			expect(fakeStorageModel.deleteFile.args.map(([id]) => id)).to.deep.equal(['bound', 'abandoned']);
		});

		const mediaId = 'c'.repeat(32);
		const federation = { mrid: '!dm:rc1', serverName: 'rc1', mediaId, mxcUri: `mxc://rc1/${mediaId}`, encrypted: true };
		const upload = { rid: 'room', userId: 'me', name: `${mediaId}.bin`, type: 'application/octet-stream', size: 2, federation };
		const content = Buffer.from([1, 2]);
		const findRoom = sinon.stub();

		beforeEach(() => {
			const room = {
				_id: 'room',
				t: 'd',
				federated: true,
				federation: { version: 1, origin: 'rc1', mrid: federation.mrid, encryption: { algorithm: 'm.megolm.v1.aes-sha2' } },
			};
			mockModel('Rooms', { findOneById: findRoom.resolves(room) });
			mockModel('Users', { findOneById: sinon.stub().resolves({ _id: 'me' }) });
			for (const name of ['FileUpload_Enabled', 'FileUpload_Enabled_Direct', 'E2E_Enable_Encrypt_Files']) settingsGetMap.set(name, true);
		});

		it('refuses ordinary and device uploads while Matrix provisioning is pending', async () => {
			for (const marker of [{ version: 1 }, { version: 1, encryption: { algorithm: 'm.megolm.v1.aes-sha2' } }]) {
				findRoom.resolves({ _id: 'room', t: 'd', federated: true, federation: marker });
				await rejects(FileUpload.validateFileUpload({ ...upload, federation: undefined }, content), /Matrix room/);
				await rejects(FileUpload.validateFileUpload(upload, content), /Matrix room/);
			}
		});

		it('allows only room-bound opaque federation data, never native uploads or mixed metadata', async () => {
			expect(await FileUpload.validateFileUpload(upload, content)).to.equal(true);
			for (const changes of [
				{ federation: undefined },
				{ federation: { ...federation, encrypted: undefined } },
				{ federation: { ...federation, mrid: '!elsewhere:rc1' } },
				{ federation: { ...federation, mxcUri: 'mxc://elsewhere/other' } },
				{ type: 'image/png' },
				{ name: 'portrait.png' },
				{ size: 1 },
				{ content: { algorithm: 'native', ciphertext: 'native' } },
			]) {
				await rejects(FileUpload.validateFileUpload({ ...upload, ...changes }, content), /Encrypted Matrix/);
			}
		});

		it('keeps upload policy in force and blocks ordinary file URLs even when uploads are public', async () => {
			for (const name of ['FileUpload_Enabled', 'FileUpload_Enabled_Direct', 'E2E_Enable_Encrypt_Files']) {
				settingsGetMap.set(name, false);
				await rejects(FileUpload.validateFileUpload(upload, content));
				settingsGetMap.set(name, true);
			}
			await rejects(FileUpload.validateFileUpload({ ...upload, size: 1025 }, Buffer.alloc(1025)), /File_exceeds/);
			expect(await FileUpload.requestCanAccessFiles({ url: '/file-upload/id/name' }, upload)).to.equal(false);
		});
	});

	describe('requestCanAccessFiles', () => {
		it('should allow access if FileUpload_ProtectFiles is false', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', false);

			const request = {
				headers: {},
				url: '/file-upload/test-file-id/test-file.png',
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request);
			expect(result).to.be.true;
		});

		it('should allow access if no url is provided', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', true);

			const request = {
				headers: {},
				url: undefined,
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request);
			expect(result).to.be.true;
		});

		it('should deny access if FileUpload_Enable_json_web_token_for_files is true but no token is provided', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', true);
			settingsGetMap.set('FileUpload_Enable_json_web_token_for_files', true);

			const request = {
				headers: {},
				url: '/file-upload/test-file-id/test-file.png',
			} as any;

			const file = {
				_id: 'test-file-id',
				rid: 'test-room-id',
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request, file);
			expect(result).to.be.false;
		});

		it('should deny access if FileUpload_json_web_token_secret_for_files is not configured', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', true);
			settingsGetMap.set('FileUpload_Enable_json_web_token_for_files', true);
			settingsGetMap.set('FileUpload_json_web_token_secret_for_files', '');

			const request = {
				headers: {},
				url: '/file-upload/test-file-id/test-file.png?token=some-token',
			} as any;

			const file = {
				_id: 'test-file-id',
				rid: 'test-room-id',
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request, file);
			expect(result).to.be.false;
			expect(systemLoggerStub.error.calledOnce).to.be.true;
		});

		it('should deny access if an invalid token is provided', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', true);
			settingsGetMap.set('FileUpload_Enable_json_web_token_for_files', true);
			settingsGetMap.set('FileUpload_json_web_token_secret_for_files', 'test-secret');
			validateAndDecodeJWTStub.returns(null);

			const request = {
				headers: {},
				url: '/file-upload/test-file-id/test-file.png?token=invalid-token',
			} as any;

			const file = {
				_id: 'test-file-id',
				rid: 'test-room-id',
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request, file);
			expect(result).to.be.false;
			expect(validateAndDecodeJWTStub.calledOnce).to.be.true;
		});

		it('should deny access if token is invalid or payload cannot be decoded', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', true);
			settingsGetMap.set('FileUpload_Enable_json_web_token_for_files', true);
			settingsGetMap.set('FileUpload_json_web_token_secret_for_files', 'test-secret');
			validateAndDecodeJWTStub.returns(null);

			const request = {
				headers: {},
				url: '/file-upload/test-file-id/test-file.png?token=valid-token',
			} as any;

			const file = {
				_id: 'test-file-id',
				rid: 'test-room-id',
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request, file);
			expect(result).to.be.false;
		});

		it('should deny access if the fileId and rid in the token do not match the requested file', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', true);
			settingsGetMap.set('FileUpload_Enable_json_web_token_for_files', true);
			settingsGetMap.set('FileUpload_json_web_token_secret_for_files', 'test-secret');
			validateAndDecodeJWTStub.returns({ fileId: 'different-file-id', rid: 'different-room-id', userId: 'test-user-id' });

			const request = {
				headers: {},
				url: '/file-upload/test-file-id/test-file.png?token=valid-token',
			} as any;

			const file = {
				_id: 'test-file-id',
				rid: 'test-room-id',
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request, file);
			expect(result).to.be.false;
		});

		it('should deny access if file object is not provided when using JWT', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', true);
			settingsGetMap.set('FileUpload_Enable_json_web_token_for_files', true);
			settingsGetMap.set('FileUpload_json_web_token_secret_for_files', 'test-secret');
			validateAndDecodeJWTStub.returns({ fileId: 'test-file-id', rid: 'test-room-id', userId: 'test-user-id' });

			const request = {
				headers: {},
				url: '/file-upload/test-file-id/test-file.png?token=valid-token',
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request, undefined);
			expect(result).to.be.false;
		});

		it('should allow access when everything is valid: token is valid, secret configured, and file/room match', async () => {
			settingsGetMap.set('FileUpload_ProtectFiles', true);
			settingsGetMap.set('FileUpload_Enable_json_web_token_for_files', true);
			settingsGetMap.set('FileUpload_json_web_token_secret_for_files', 'test-secret');
			validateAndDecodeJWTStub.returns({ fileId: 'test-file-id', rid: 'test-room-id', userId: 'test-user-id' });

			const request = {
				headers: {},
				url: '/file-upload/test-file-id/test-file.png?token=valid-token',
			} as any;

			const file = {
				_id: 'test-file-id',
				rid: 'test-room-id',
			} as any;

			const result = await FileUpload.requestCanAccessFiles(request, file);
			expect(result).to.be.true;
			expect(validateAndDecodeJWTStub.calledOnceWith('valid-token', 'test-secret')).to.be.true;
		});

		describe('livechat room-based authorization (rc_room_type=l)', () => {
			it('should allow access when livechat credentials are valid and file belongs to the same room', async () => {
				settingsGetMap.set('FileUpload_ProtectFiles', true);
				const canAccessUploadedFileStub = sinon.stub().resolves(true);
				roomCoordinatorStub.getRoomDirectives.returns({ canAccessUploadedFile: canAccessUploadedFileStub });

				const request = {
					headers: {},
					url: '/file-upload/test-file-id/test-file.png?rc_room_type=l&rc_rid=room-1&rc_token=visitor-token',
				} as any;

				const file = { _id: 'test-file-id', rid: 'room-1' } as any;

				const result = await FileUpload.requestCanAccessFiles(request, file);
				expect(result).to.be.true;
				expect(canAccessUploadedFileStub.calledOnce).to.be.true;
			});

			it('should deny access when livechat credentials are valid but file belongs to a different room', async () => {
				settingsGetMap.set('FileUpload_ProtectFiles', true);
				const canAccessUploadedFileStub = sinon.stub().resolves(false);
				roomCoordinatorStub.getRoomDirectives.returns({ canAccessUploadedFile: canAccessUploadedFileStub });

				const request = {
					headers: {},
					url: '/file-upload/victim-file-id/secret.txt?rc_room_type=l&rc_rid=room-attacker&rc_token=attacker-token',
				} as any;

				// File belongs to victim's room, not the attacker's room
				const file = { _id: 'victim-file-id', rid: 'room-victim' } as any;

				const result = await FileUpload.requestCanAccessFiles(request, file);
				expect(result).to.be.false;
			});

			it('should pass the file object to canAccessUploadedFile', async () => {
				settingsGetMap.set('FileUpload_ProtectFiles', true);
				const canAccessUploadedFileStub = sinon.stub().resolves(true);
				roomCoordinatorStub.getRoomDirectives.returns({ canAccessUploadedFile: canAccessUploadedFileStub });

				const request = {
					headers: {},
					url: '/file-upload/test-file-id/test-file.png?rc_room_type=l&rc_rid=room-1&rc_token=visitor-token',
				} as any;

				const file = { _id: 'test-file-id', rid: 'room-1' } as any;

				await FileUpload.requestCanAccessFiles(request, file);

				const callArgs = canAccessUploadedFileStub.firstCall.args;
				expect(callArgs[1]).to.deep.equal(file);
			});

			it('should deny access when rc_room_type is provided but canAccessUploadedFile returns false', async () => {
				settingsGetMap.set('FileUpload_ProtectFiles', true);
				const canAccessUploadedFileStub = sinon.stub().resolves(false);
				roomCoordinatorStub.getRoomDirectives.returns({ canAccessUploadedFile: canAccessUploadedFileStub });

				const request = {
					headers: {},
					url: '/file-upload/test-file-id/test-file.png?rc_room_type=l&rc_rid=room-1&rc_token=invalid-token',
				} as any;

				const file = { _id: 'test-file-id', rid: 'room-1' } as any;

				const result = await FileUpload.requestCanAccessFiles(request, file);
				expect(result).to.be.false;
			});
		});
	});

	describe('proxyFile', () => {
		const fileUrl = 'https://bucket.s3.amazonaws.com/file-id?X-Amz-Signature=abc';

		const createStorageRequest = () => Object.assign(new EventEmitter(), { destroy: sinon.stub() });

		const createUpstream = (statusCode: number, headers: Record<string, string>, body = '') => {
			const fileRes = Object.assign(Readable.from([Buffer.from(body)]), { statusCode, headers });
			return {
				get: sinon.stub().callsFake((_url, _options, callback) => {
					callback(fileRes);
					return createStorageRequest();
				}),
			};
		};

		const createResponse = () => {
			const headers = new Map<string, string>();
			const res = Object.assign(new PassThrough(), {
				statusCode: 200,
				setHeader: (name: string, value: string | number) => headers.set(name.toLowerCase(), String(value)),
				removeHeader: (name: string) => headers.delete(name.toLowerCase()),
				writeHead(statusCode: number) {
					res.statusCode = statusCode;
					return res;
				},
			});
			return { res: res as any, headers, body: text(res) };
		};

		it('should forward the requested byte range and relay the partial response', async () => {
			const request = createUpstream(
				206,
				{
					'accept-ranges': 'bytes',
					'content-length': '4',
					'content-range': 'bytes 2-5/720467',
					'content-type': 'audio/mpeg',
					'etag': '"abc"',
					'x-amz-request-id': 'internal',
				},
				'data',
			);
			const { res, headers, body } = createResponse();
			const req = { headers: { 'range': 'bytes=2-5', 'if-range': '"abc"', 'cookie': 'rc_token=secret' } } as any;

			FileUpload.proxyFile('Audio record.mp3', fileUrl, false, request, req, res);

			expect(request.get.firstCall.args[1]).to.deep.equal({ headers: { 'range': 'bytes=2-5', 'if-range': '"abc"' } });
			expect(await body).to.equal('data');
			expect(res.statusCode).to.equal(206);
			expect(Object.fromEntries(headers)).to.deep.equal({
				'content-disposition': 'inline; filename="Audio%20record.mp3"',
				'accept-ranges': 'bytes',
				'content-length': '4',
				'content-range': 'bytes 2-5/720467',
				'content-type': 'audio/mpeg',
				'etag': '"abc"',
			});
		});

		it('should relay the whole file when no range is requested', async () => {
			const request = createUpstream(200, { 'accept-ranges': 'bytes', 'content-length': '4', 'content-type': 'audio/mpeg' }, 'data');
			const { res, headers, body } = createResponse();

			FileUpload.proxyFile('audio.mp3', fileUrl, true, request, { headers: {} } as any, res);

			expect(request.get.firstCall.args[1]).to.deep.equal({ headers: {} });
			expect(await body).to.equal('data');
			expect(res.statusCode).to.equal(200);
			expect(headers.get('content-disposition')).to.equal('attachment; filename="audio.mp3"');
			expect(headers.get('accept-ranges')).to.equal('bytes');
			expect(headers.get('content-length')).to.equal('4');
		});

		it('should answer an unsatisfiable range with 416 and the file size', async () => {
			const request = createUpstream(416, { 'content-range': 'bytes */720467' }, '<Error/>');
			const { res, headers, body } = createResponse();

			FileUpload.proxyFile('audio.mp3', fileUrl, false, request, { headers: { range: 'bytes=999999-' } } as any, res);

			expect(await body).to.equal('');
			expect(res.statusCode).to.equal(416);
			expect(headers.get('content-range')).to.equal('bytes */720467');
		});

		it('should fail with 500 when the storage refuses the request', async () => {
			const request = createUpstream(403, { 'content-type': 'application/xml' }, '<Error/>');
			const { res, headers, body } = createResponse();

			FileUpload.proxyFile('audio.mp3', fileUrl, false, request, { headers: {} } as any, res);

			expect(await body).to.equal('');
			expect(res.statusCode).to.equal(500);
			expect(headers.get('x-rc-proxyfile-status')).to.equal('403');
			expect(headers.has('content-type')).to.be.false;
		});

		it('should release the storage response when the client goes away', async () => {
			const fileRes = Object.assign(new PassThrough(), { statusCode: 200, headers: {} });
			const res = Object.assign(new PassThrough(), { setHeader: sinon.stub() });

			FileUpload.proxyFile(
				'audio.mp3',
				fileUrl,
				false,
				{ get: sinon.stub().yields(fileRes).returns(createStorageRequest()) },
				{ headers: {} } as any,
				res,
			);
			res.destroy();
			await once(res, 'close');

			expect(fileRes.destroyed).to.be.true;
		});

		it('should release the storage response when the client left before the storage answered', () => {
			const fileRes = Object.assign(new PassThrough(), { statusCode: 200, headers: {} });
			const res = Object.assign(new PassThrough(), { setHeader: sinon.stub() });
			const request = { get: sinon.stub().returns(createStorageRequest()) };

			FileUpload.proxyFile('audio.mp3', fileUrl, false, request, { headers: {} } as any, res);
			res.destroy();

			expect(() => request.get.firstCall.args[2](fileRes)).to.not.throw();
			expect(fileRes.destroyed).to.be.true;
		});

		it('should abort the storage request when the client leaves before the storage answers', async () => {
			const storageRequest = createStorageRequest();
			const res = Object.assign(new PassThrough(), { setHeader: sinon.stub() });

			FileUpload.proxyFile('audio.mp3', fileUrl, false, { get: sinon.stub().returns(storageRequest) }, { headers: {} } as any, res);
			res.destroy();
			await once(res, 'close');

			expect(storageRequest.destroy.calledOnce).to.be.true;
		});

		it('should not abort the storage request once the file was relayed', async () => {
			const request = createUpstream(200, { 'content-length': '4' }, 'data');
			const { res, body } = createResponse();

			FileUpload.proxyFile('audio.mp3', fileUrl, false, request, { headers: {} } as any, res);
			expect(await body).to.equal('data');
			if (!res.closed) {
				await once(res, 'close');
			}

			expect(request.get.firstCall.returnValue.destroy.called).to.be.false;
		});

		it('should fail with 500 when the storage cannot be reached', async () => {
			const storageRequest = createStorageRequest();
			const request = { get: sinon.stub().returns(storageRequest) };
			const { res, body } = createResponse();

			FileUpload.proxyFile('audio.mp3', fileUrl, false, request, { headers: {} } as any, res);
			storageRequest.emit('error', new Error('connect ECONNREFUSED'));

			expect(await body).to.equal('');
			expect(res.statusCode).to.equal(500);
			expect(systemLoggerStub.error.calledOnce).to.be.true;
		});

		it('should cut the transfer when the storage connection breaks after the headers were sent', () => {
			const storageRequest = createStorageRequest();
			const res = Object.assign(new PassThrough(), { setHeader: sinon.stub(), headersSent: true });

			FileUpload.proxyFile('audio.mp3', fileUrl, false, { get: sinon.stub().returns(storageRequest) }, { headers: {} } as any, res);
			res.setHeader.resetHistory();
			storageRequest.emit('error', new Error('read ECONNRESET'));

			expect(res.destroyed).to.be.true;
			expect(res.setHeader.called).to.be.false;
		});
	});
});
