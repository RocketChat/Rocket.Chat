import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { IUploadFileParams } from '@rocket.chat/core-services';
import { EventRejectedError, MatrixError } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import { register } from 'prom-client';
import sinon from 'sinon';

import { matrixDeviceId } from '../../../server/lib/messages/matrixDeviceId';
import { isMatrixDeviceRequest, matrixAudience } from './matrixDeviceRoom';

class PermissionDenied extends Error {}

describe('Matrix device API', () => {
	const limit = 16 * 1024 * 1024;
	const encryption = { algorithm: 'm.megolm.v1.aes-sha2' };
	const federation = { version: 1, origin: 'rc1', mrid: '!dm:rc1' };
	const room = { _id: 'room', t: 'd', usersCount: 2, federated: true, federation: { ...federation, encryption } };
	const event = (content: object) => ({ eventId: '$event', getContent: () => content });
	const member = event({ membership: 'join' });
	const state = new Map([
		['m.room.create:', event({})],
		['m.room.encryption:', event(encryption)],
		['m.room.member:@me:rc1', member],
		['m.room.member:@peer:hs1:8448', member],
		['m.room.member:@old:hs2', event({ membership: 'leave' })],
	]);
	const uploadFile = sinon.stub();
	const getFileBuffer = sinon.stub();
	const download = sinon.stub();
	const findFile = sinon.stub();
	const validate = sinon.stub();
	const status = sinon.stub();
	const wasIdentityReset = sinon.stub();
	const client = sinon.stub();
	const retire = sinon.stub();
	const findUser = sinon.stub();
	const findSubscription = sinon.stub();
	const canUserAccessFederation = sinon.stub();
	const hasModule = sinon.stub();
	const getConfig = sinon.stub();
	const getLatestRoomState = sinon.stub();
	const directoryRevision = sinon.stub();
	const cachedRevision = sinon.stub();
	const verificationEvents = sinon.stub();
	const getEncryptedHistoryAbsences = sinon.stub();
	const findMessages = sinon.stub();
	const findMessage = sinon.stub();
	const findDeleted = sinon.stub();
	const findAdmission = sinon.stub();
	const findOriginal = sinon.stub();
	const getEventById = sinon.stub();
	const findStateAtEvent = sinon.stub();
	const canAccessRoomAsync = sinon.stub();
	const sendVerificationEvent = sinon.stub();
	const findRoom = sinon.stub();
	const hasAllPermission = sinon.stub();
	const sendStateEvent = sinon.stub();
	const syncRoomEncryption = sinon.stub();
	const deviceId = matrixDeviceId('test');
	const account = {
		_id: 'me',
		username: 'me',
		active: true,
		roles: ['user'],
		emails: [{ address: 'me@rc1', verified: true }],
		services: { resume: { loginTokens: [{ hashedToken: 'test', when: new Date() }] } },
	};
	const revision = 'a'.repeat(64);
	const audience = matrixAudience(room.federation.mrid, state, revision);
	const grant = { uid: 'me', rid: room._id, sender: '@me:rc1', deviceId, revision, audience };
	let checkDelivery: (scope: typeof grant) => Promise<string[] | false>;
	let maySend: (encrypted: boolean) => boolean;
	const findOneByUsername = sinon.stub();
	const notifyUser = sinon.stub();
	let wake: (userId: string) => Promise<void>;
	const settings = new Map<string, number | boolean>();
	const bytes = Buffer.from([0, 1, 254, 255]);
	const remote = 'mxc://hs1:8448/file_1-A';
	let post: (this: object) => Promise<unknown>;
	let sendFile: typeof post;
	let getFile: typeof post;
	let validScope: (value: unknown) => boolean;
	let validDownload: (value: unknown) => boolean;
	const scope = { rid: room._id, deviceId };
	const mediaLogin = { token: 'test', userId: 'me', user: account };
	const upload = (body: BodyInit = bytes, headers: Record<string, string> = {}, params: object = scope) => {
		const request = new Request('https://rc1/', {
			method: 'POST',
			body,
			duplex: 'half',
			headers: { 'x-auth-token': 'test', 'content-type': 'application/octet-stream', ...headers },
		} as RequestInit);
		return sendFile.call({ ...mediaLogin, request, queryParams: params });
	};
	const fetchFile = (url: string, size = bytes.length, params: object = scope) =>
		getFile.call({
			...mediaLogin,
			request: new Request('https://rc1/', { headers: { 'x-auth-token': 'test' } }),
			bodyParams: { ...params, url, size },
		});
	async function expectBytes(result: unknown) {
		const { statusCode, headers, body } = result as { statusCode: number; headers: Record<string, string>; body: BodyInit };
		expect(statusCode).to.equal(200);
		const response = new Response(body, { headers });
		expect(response.headers.get('content-type')).to.equal('application/octet-stream');
		expect(response.headers.get('content-length')).to.equal(String(bytes.length));
		expect(Buffer.from(await response.arrayBuffer())).to.deep.equal(bytes);
	}
	let resumeLogin: typeof post;
	const resumeMatrixLogin = sinon.stub();
	const enrollMatrixLogin = sinon.stub();
	const query = sinon.stub();
	let diagnostic: typeof post;
	let enableEncryption: typeof post;
	let validEnable: (value: unknown) => boolean;
	let validReport: (value: unknown) => boolean;

	const request = (op: string, body: object, rid?: string) =>
		post.call({
			request: { headers: new Headers({ 'x-auth-token': 'test' }) },
			token: 'test',
			userId: 'me',
			user: { username: 'me', _id: 'me' },
			bodyParams: { op, body, rid, deviceId: matrixDeviceId('test') },
		});
	const call = (op: string, body: object) => request(op, body, room._id);

	before(async () => {
		mockModel('Users', { findOneByUsername, findOneById: findUser, resumeMatrixLogin, enrollMatrixLogin });
		mockModel('Settings', { getValueById: async () => 7 });
		mockModel('Rooms', { findOneById: findRoom });
		mockModel('Messages', {
			findByRoomIdAndMessageIds: findMessages,
			findOneByFederationId: findOriginal,
			findOneById: findMessage,
			trashFindOneById: findDeleted,
		});
		mockModel('MatrixLocalSends', { findOneById: findAdmission });
		mockModel('Subscriptions', { findOneByRoomIdAndUserId: findSubscription });
		mockModel('Uploads', { findByFederationMediaIdAndServerName: findFile });
		const v1 = {
			get: sinon.stub(),
			post(path: string, options: { body: typeof validReport; query: typeof validScope }, handler: typeof post) {
				if (path === 'federation.e2ee.media.upload') {
					sendFile = handler;
					validScope = options.query;
				}
				if (path === 'federation.e2ee.media.download') {
					getFile = handler;
					validDownload = options.body;
				}
				if (path === 'federation.e2ee') post = handler;
				if (path === 'federation.e2ee.resume') resumeLogin = handler;
				if (path === 'federation.e2ee.enable') {
					enableEncryption = handler;
					validEnable = options.body;
				}
				if (path === 'federation.e2ee.diagnostics') {
					diagnostic = handler;
					validReport = options.body;
				}
			},
			forbidden: () => 403,
			failure: (error: string | object) => (typeof error === 'object' ? error : 400),
			internalError: () => 500,
			success: ({ result }: { result: object }) => result,
		};
		mock.module('../../../server/api', { exports: { API: { v1 } } });
		mock.module('../../../server/api/lib/getTrimmedServerVersion', { exports: { getTrimmedServerVersion: () => '1' } });
		mock.module('../../../server/api/v1/middlewares/logger', { exports: { nodeLoggerMiddleware: sinon.stub() } });
		mock.module('../../../server/lib/http/httpServer', { exports: { httpApp: { use: sinon.stub() } } });
		mock.module('../../../server/lib/notifications/core/lib/Notifications', { exports: { default: { notifyUser } } });
		mock.module('@rocket.chat/http-router', { exports: { mountRouter: sinon.stub(), nodeHandler: sinon.stub() } });
		mock.module('../../../server/lib/authorization/canSendMessage', {
			exports: { validateRoomMessagePermissionsAsync: validate, RoomMessagePermissionError: PermissionDenied },
		});
		mock.module('../../../server/lib/authorization', { exports: { canAccessRoomAsync } });
		mock.module('../../../server/settings', { exports: { settings: { get: (name: string) => settings.get(name) } } });
		mock.module('@rocket.chat/license', { exports: { License: { hasModule } } });
		mock.module('@rocket.chat/core-services', {
			exports: {
				Authorization: { hasAllPermission },
				FederationMatrix: { canUserAccessFederation },
				Upload: { uploadFile, getFileBuffer },
			},
		});
		mock.module('@rocket.chat/federation-matrix', {
			exports: {
				EventRejectedError,
				roomIdSchema: { parse: (id: string) => id },
				syncRoomEncryption,
				getFederationRoutes: () => ({ matrix: { base: '/matrix' }, wellKnown: { base: '/well-known' }, matrixRTC: { base: '/matrixrtc' } }),
				federationSDK: {
					getConfig,
					sendVerificationEvent,
					sendStateEvent,
					getLatestRoomState,
					getEncryptedHistoryAbsences,
					getEventById,
					findStateAtEvent,
					e2ee: {
						query,
						status,
						client,
						retire,
						wasIdentityReset,
						revision: directoryRevision,
						cachedRevision,
						verificationEvents,
						onWake: (listener: typeof wake) => {
							wake = listener;
						},
						onKeyDelivery: (check: typeof checkDelivery, enabled: typeof maySend) => {
							checkDelivery = check;
							maySend = enabled;
						},
					},
					downloadFromRemoteServer: download,
				},
			},
		});
		// Register routes only after replacing the Meteor server and its dependencies.
		const { registerFederationRoutes } = await import('./federation');
		await registerFederationRoutes();
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		for (const stub of [
			findFile,
			getFileBuffer,
			uploadFile,
			download,
			status,
			validate,
			client,
			retire,
			findOneByUsername,
			notifyUser,
			verificationEvents,
			findRoom,
			hasAllPermission,
			sendStateEvent,
			syncRoomEncryption,
			findMessage,
			findDeleted,
			findAdmission,
			getEncryptedHistoryAbsences,
			findMessages,
			findOriginal,
			getEventById,
			findStateAtEvent,
			canAccessRoomAsync,
			findUser,
			findSubscription,
			canUserAccessFederation,
			hasModule,
			getLatestRoomState,
			getConfig,
			wasIdentityReset,
			directoryRevision,
			cachedRevision,
			sendVerificationEvent,
		])
			stub.reset();
		findUser.callsFake(async (uid: string) => (uid === account._id ? account : null));
		resumeMatrixLogin.reset();
		enrollMatrixLogin.reset();
		query.reset();
		query.resolves({ device_keys: { '@me:rc1': { [deviceId]: { keys: { [`ed25519:${deviceId}`]: 'A'.repeat(43) } } } } });
		enrollMatrixLogin.resolves({ modifiedCount: 1 });
		findRoom.resolves(room);
		findSubscription.callsFake(async (rid: string, uid: string) => (rid === room._id && uid === account._id ? {} : null));
		canUserAccessFederation.resolves(true);
		hasModule.returns(true);
		canAccessRoomAsync.resolves(true);
		getConfig.returns('rc1');
		getLatestRoomState.resolves(state);
		status.resolves('active');
		uploadFile.callsFake(async ({ details, federation }: IUploadFileParams) => ({ ...details, federation, complete: true, _id: 'stored' }));
		for (const key of [
			'Federation_Service_Enabled',
			'Federation_Service_Join_Encrypted_Rooms',
			'FileUpload_Enabled',
			'FileUpload_Enabled_Direct',
			'E2E_Enable_Encrypt_Files',
		])
			settings.set(key, true);
		settings.set('FileUpload_MaxFileSize', -1);
	});

	describe('soft logout', () => {
		const old = matrixDeviceId('prior');
		const userId = '@me:rc1';
		const { privateKey, publicKey } = generateKeyPairSync('ed25519');
		const key = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64').replace(/=+$/, '');
		const binding = { deviceId: old, userId, publicKey: key };
		const proof = (login = deviceId, uid = 'me') =>
			sign(null, Buffer.from(JSON.stringify(['rc-matrix-resume-v1', uid, userId, old, login])), privateKey)
				.toString('base64')
				.replace(/=+$/, '');
		const attempt = (signature = proof()) =>
			resumeLogin.call({
				request: { headers: new Headers({ 'x-auth-token': 'test' }) },
				user: account,
				userId: account._id,
				token: 'test',
				bodyParams: { deviceId: old, signature },
			});

		beforeEach(() => {
			resumeMatrixLogin.resolves({ modifiedCount: 1 });
			findUser.resolves({ ...account, services: { resume: { ...account.services.resume, matrixSuspended: [binding] } } });
		});

		it('enrolls the homeserver key rather than a key selected by the request', async () => {
			client.resolves({});
			await request('upload', { device_keys: { keys: { [`ed25519:${deviceId}`]: 'B'.repeat(43) } } });
			sinon.assert.calledOnceWithExactly(
				enrollMatrixLogin,
				'me',
				'test',
				{ deviceId, userId, publicKey: 'A'.repeat(43) },
				sinon.match.date,
			);
		});

		it('can transfer a binding before the expired login sweep, but never from a current login', async () => {
			const previous = { hashedToken: 'prior', when: new Date(), matrixDevice: binding };
			findUser.resolves({ ...account, services: { resume: { loginTokens: [previous, ...account.services.resume.loginTokens] } } });
			expect(await attempt()).to.deep.equal({ resumed: false });
			previous.when = new Date(0);
			expect(await attempt()).to.deep.equal({ resumed: true });
			sinon.assert.calledOnce(resumeMatrixLogin);
		});

		it('requires the same account, browser key and fresh login and refuses a revoked or no-longer-suspended device', async () => {
			expect(await attempt(proof(matrixDeviceId('other')))).to.deep.equal({ resumed: false });
			expect(await attempt(proof(deviceId, 'another'))).to.deep.equal({ resumed: false });
			status.resolves('revoked');
			expect(await attempt()).to.deep.equal({ resumed: false });
			sinon.assert.notCalled(resumeMatrixLogin);
			status.resolves('active');
			resumeMatrixLogin.resolves({ modifiedCount: 0 });
			expect(await attempt()).to.deep.equal({ resumed: false });
			findUser.resolves(account);
			expect(await attempt()).to.deep.equal({ resumed: false });
			sinon.assert.calledOnce(resumeMatrixLogin);
		});

		it('binds only the original device, with idempotent retry for the same login', async () => {
			expect(await attempt()).to.deep.equal({ resumed: true });
			sinon.assert.calledOnceWithExactly(resumeMatrixLogin, 'me', 'test', binding, sinon.match.date);
			findUser.resolves({
				...account,
				services: { resume: { loginTokens: [{ ...account.services.resume.loginTokens[0], matrixDevice: binding }] } },
			});
			expect(await attempt()).to.deep.equal({ resumed: true });
			sinon.assert.calledOnce(resumeMatrixLogin);
			expect(await request('info', {})).to.equal(403);
			expect(
				await post.call({
					request: { headers: new Headers({ 'x-auth-token': 'test' }) },
					token: 'test',
					userId: 'me',
					user: account,
					bodyParams: { op: 'info', body: {}, deviceId: old },
				}),
			).to.deep.equal({ userId, status: 'active' });
		});
	});

	describe('sealed text delivery', () => {
		const messageId = 'outbound';
		const sessionId = 'session+/';
		const content = { ...encryption, ciphertext: 'sealed+/==', session_id: sessionId, device_id: deviceId };
		const hash = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');
		const body = { messageId, sessionId, ciphertextHash: hash(content.ciphertext) };
		const u = { _id: account._id, username: account.username };
		const ts = new Date(100);
		const message = { _id: messageId, rid: room._id, t: 'e2e', msg: '', ts, u, content };
		const federation = { version: 1, sender: grant.sender, eventId: '$accepted', originServerTs: 110 };
		const work = {
			_id: messageId,
			roomId: room.federation.mrid,
			sender: grant.sender,
			deviceId,
			admissionId: 'private',
			digest: hash(JSON.stringify([room._id, u._id, u.username, ts, content])),
		};
		const check = () => call('delivery', body);

		beforeEach(() => {
			findMessage.resolves(null);
			findAdmission.resolves(null);
			findDeleted.resolves(null);
		});

		it('allows retry only when the primary has no message, outstanding admission or deletion record', async () => {
			expect(isMatrixDeviceRequest({ op: 'delivery', rid: room._id, deviceId, body })).to.equal(true);
			expect(await check()).to.deep.equal({ status: 'absent' });
			for (const read of [findMessage, findAdmission, findDeleted]) {
				sinon.assert.calledOnceWithExactly(read, messageId, sinon.match({ readPreference: 'primary' }));
			}
			findDeleted.resolves({ _id: messageId });
			expect(await check()).to.deep.equal({ status: 'conflict' });
			findDeleted.resolves(null);
			findAdmission.resolves(work);
			expect(await check()).to.deep.equal({ status: 'conflict' });
		});

		it('acknowledges exact, durable work before and after projection without returning any content', async () => {
			findMessage.resolves(message);
			findAdmission.resolves(work);
			expect(await check()).to.deep.equal({ status: 'accepted' });
			findMessage.resolves({ ...message, federation });
			expect(await check()).to.deep.equal({ status: 'accepted' });
			findAdmission.resolves(null);
			expect(await check()).to.deep.equal({ status: 'accepted' });
			sinon.assert.notCalled(client);
		});

		it('never acknowledges a cancelled send, stale or unrelated admission, or a pending edit', async () => {
			findMessage.resolves(message);
			expect(await check()).to.deep.equal({ status: 'conflict' });
			for (const change of [
				{ digest: hash('other') },
				{ roomId: '!other:rc1' },
				{ sender: '@other:rc1' },
				{ deviceId: 'other' },
				{ edit: { originalId: 'other', content } },
			]) {
				findAdmission.resolves({ ...work, ...change });
				expect(await check()).to.deep.equal({ status: 'conflict' });
			}
		});

		it('gives the same opaque conflict for another owner, room, device, envelope or deleted message', async () => {
			for (const change of [
				{ u: { ...u, _id: 'other' } },
				{ u: { ...u, username: 'other' } },
				{ rid: 'elsewhere' },
				{ content: { ...content, ciphertext: 'another' } },
				{ content: { ...content, session_id: 'another' } },
				{ content: { ...content, device_id: 'another' } },
				{ content: { ...content, algorithm: 'other' } },
				{ federation: { ...federation, sender: '@other:rc1' } },
				{ federation: { ...federation, eventId: '' } },
				{ _hidden: true },
				{ t: 'rm' },
				{ editedAt: new Date(105) },
				{ private: true },
				{ temp: true },
			]) {
				findMessage.resolves({ ...message, federation, ...change });
				expect(await check()).to.deep.equal({ status: 'conflict' });
			}
		});

		it('rejects malformed, coercible or extra fields without checking any message', async () => {
			for (const invalid of [
				{},
				{ ...body, messageId: '' },
				{ ...body, sessionId: ' ' },
				{ ...body, messageId: 123 },
				{ ...body, sessionId: true },
				{ ...body, messageId: 'x'.repeat(256) },
				{ ...body, sessionId: 'x'.repeat(256) },
				{ ...body, ciphertextHash: 'A'.repeat(64) },
				{ ...body, ciphertextHash: 'x'.repeat(64) },
				{ ...body, ciphertextHash: body.ciphertextHash.slice(1) },
				{ ...body, ciphertext: content.ciphertext },
			]) {
				expect(await call('delivery', invalid)).to.equal(400);
			}
			sinon.assert.notCalled(findMessage);
			sinon.assert.notCalled(findAdmission);
			sinon.assert.notCalled(findDeleted);
		});

		it('requires the current login, an active device, a subscription and access to the encrypted room', async () => {
			expect(await request('delivery', body)).to.equal(403);
			findUser.resolves(null);
			expect(await check()).to.equal(403);
			findUser.resolves(account);
			status.resolves('revoked');
			expect(await check()).to.equal(403);
			status.resolves('active');
			findSubscription.resolves({ status: 'banned' });
			expect(await check()).to.equal(403);
			findSubscription.resolves({});
			canAccessRoomAsync.resolves(false);
			expect(await check()).to.equal(403);
			canAccessRoomAsync.resolves(true);
			findRoom.resolves({ ...room, federation });
			expect(await check()).to.equal(403);
			findRoom.resolves(room);
			getLatestRoomState.resolves(new Map(state).set('m.room.member:@me:rc1', event({ membership: 'leave' })));
			expect(await check()).to.equal(403);
			sinon.assert.notCalled(findMessage);
			sinon.assert.notCalled(findAdmission);
			sinon.assert.notCalled(findDeleted);
		});
	});

	describe('encrypted quote lookup', () => {
		const sender = '@peer:hs1:8448';
		const eventId = '$original';
		const body = { eventId };
		const u = { _id: 'peer', username: sender, name: 'Author' };
		const content = { ...encryption, ciphertext: 'encrypted', session_id: 'session', sender_key: 'key', device_id: 'device' };
		const federation = { version: 1, eventId, sender, originServerTs: 100 };
		const original = {
			_id: 'local',
			rid: room._id,
			t: 'e2e',
			e2e: 'pending',
			msg: '',
			ts: new Date(100),
			_updatedAt: new Date(110),
			u,
			content,
			federation,
		};
		const replacement = {
			eventId: '$edit',
			sender,
			originServerTs: 120,
			content: { ...content, 'ciphertext': 'edited', 'm.relates_to': { rel_type: 'm.replace', event_id: eventId } },
		};
		const edited = { ...original, federation: { ...federation, replacement, replacementRevision: 1 } };
		const stored = (id: string, encrypted = content) => ({
			_id: id,
			stateId: 'snapshot',
			event: { type: 'm.room.encrypted', room_id: room.federation.mrid, sender, content: encrypted },
		});
		const lookup = () => call('quote', body);

		beforeEach(() => {
			findOriginal.resolves(original);
			getEventById.withArgs(eventId).resolves(stored(eventId));
			getEventById.withArgs('$edit').resolves(stored('$edit', replacement.content));
			findStateAtEvent.resolves(state);
		});

		it('returns only the pending Megolm envelope, sender, timestamps and encrypted edit', async () => {
			findOriginal.resolves({
				...edited,
				attachments: [{ text: 'private' }],
				customFields: { secret: true },
				u: { ...u, emails: ['private'] },
				content: { ...content, body: 'private' },
				federation: {
					...edited.federation,
					other: 'private',
					replacement: { ...replacement, body: 'private', content: { ...replacement.content, body: 'private' } },
				},
			});
			expect(await lookup()).to.deep.equal({ message: edited });
			sinon.assert.calledOnceWithExactly(findOriginal, eventId);
			sinon.assert.notCalled(client);
		});

		it('preserves thread and explicit reply routing without copying thread metadata', async () => {
			const relation = { 'rel_type': 'm.thread', 'event_id': '$root', 'is_falling_back': false, 'm.in_reply_to': { event_id: '$prior' } };
			const thread = { ...original, tmid: 'thread', content: { ...content, 'm.relates_to': relation } };
			findOriginal.resolves({ ...thread, replies: ['someone'], tcount: 1 });
			getEventById.withArgs(eventId).resolves(stored(eventId, thread.content));
			expect(await lookup()).to.deep.equal({ message: thread });
		});

		it('rejects invalid IDs, batches, filters and overrides before any message lookup', async () => {
			for (const input of [
				{},
				{ eventId: '$' },
				{ eventId: 'local' },
				{ eventId: '$bad id' },
				{ eventId: `$${'a'.repeat(255)}` },
				{ eventId: [eventId] },
				{ eventId: { $ne: null } },
				{ ...body, userId: sender },
				{ ...body, rid: 'other' },
			])
				expect(await call('quote', input)).to.equal(400);
			sinon.assert.notCalled(findOriginal);
		});

		it('requires the current login, subscription, RC access, active device and live Matrix membership', async () => {
			expect(await request('quote', body)).to.equal(403);
			expect(
				await post.call({
					request: { headers: new Headers({ 'x-auth-token': 'test' }) },
					token: 'test',
					userId: 'me',
					user: account,
					bodyParams: { op: 'quote', body, rid: room._id, deviceId: 'another' },
				}),
			).to.equal(403);
			findSubscription.onFirstCall().resolves(null);
			expect(await lookup()).to.equal(403);
			canAccessRoomAsync.resolves(false);
			expect(await lookup()).to.equal(403);
			canAccessRoomAsync.resolves(true);
			status.resolves('revoked');
			expect(await lookup()).to.equal(403);
			status.resolves('active');
			getLatestRoomState.resolves(new Map(state).set('m.room.member:@me:rc1', event({ membership: 'leave' })));
			expect(await lookup()).to.equal(403);
			sinon.assert.notCalled(findOriginal);
		});

		it('makes missing, hidden, deleted, private, unrelated and unencrypted rows indistinguishable', async () => {
			for (const row of [
				null,
				{ ...original, rid: 'other' },
				{ ...original, federation: { ...federation, eventId: '$other' } },
				{ ...original, _hidden: true },
				{ ...original, temp: true },
				{ ...original, private: true },
				{ ...original, t: 'rm' },
				{ ...original, editedAt: new Date(100) },
				{ ...original, t: undefined, msg: 'clear' },
				{ ...original, content: { algorithm: 'rc.v1.aes-sha2', ciphertext: 'native' } },
				{ ...original, content: replacement.content },
				{ ...original, content: { ...content, ciphertext: '' } },
			]) {
				findOriginal.resolves(row);
				expect(await lookup()).to.deep.equal({ message: null });
			}
			sinon.assert.notCalled(getEventById);
		});

		it('requires positive membership at the original even before first invite or after a rejoin', async () => {
			const beforeJoin = new Map(state);
			beforeJoin.delete('m.room.member:@me:rc1');
			for (const snapshot of [
				beforeJoin,
				...['invite', 'leave', 'ban'].map((membership) => new Map(state).set('m.room.member:@me:rc1', event({ membership }))),
			]) {
				findStateAtEvent.resolves(snapshot);
				expect(await lookup()).to.deep.equal({ message: null });
			}
		});

		it('withholds redacted, unadmitted or foreign events even if the RC projection is stale', async () => {
			const admitted = stored(eventId);
			for (const record of [
				null,
				{ ...admitted, stateId: undefined },
				{ ...admitted, outlier: true },
				{ ...admitted, rejectCode: 'rejected' },
				{ ...admitted, event: { ...admitted.event, room_id: '!other:rc1' } },
				{ ...admitted, event: { ...admitted.event, content: {} } },
				{ ...admitted, event: { ...admitted.event, unsigned: { redacted_because: {} } } },
			]) {
				getEventById.withArgs(eventId).resolves(record);
				expect(await lookup()).to.deep.equal({ message: null });
			}
		});

		it('does not disclose an edit sent during a membership gap or attached to the wrong original', async () => {
			findOriginal.resolves(edited);
			findStateAtEvent.withArgs('$edit').resolves(new Map(state).set('m.room.member:@me:rc1', event({ membership: 'leave' })));
			expect(await lookup()).to.deep.equal({ message: null });
			findStateAtEvent.withArgs('$edit').resolves(state);
			const wrongTarget = { ...replacement.content, 'm.relates_to': { rel_type: 'm.replace', event_id: '$other' } };
			findOriginal.resolves({ ...original, federation: { ...federation, replacement: { ...replacement, content: wrongTarget } } });
			expect(await lookup()).to.deep.equal({ message: null });
		});
	});

	describe('confirmed history absences', () => {
		const message = (_id: string) => ({
			_id,
			t: 'e2e',
			rid: room._id,
			content: encryption,
			federation: { eventId: `$${_id}`, sender: '@peer:hs1:8448' },
		});

		it('checks only visible originals in the subscribed room for the logged-in user', async () => {
			const rows = [
				{ ...message('one'), federation: { ...message('one').federation, replacement: { eventId: '$edit' } } },
				message('two'),
				{ ...message('hidden'), _hidden: true },
				{ ...message('private'), private: true },
				{ ...message('other'), rid: 'elsewhere' },
				{ ...message('plain'), t: undefined },
				{ ...message('native'), content: { algorithm: 'rc.v1.aes-sha2' } },
			];
			findMessages.returns({ toArray: async () => rows });
			getEncryptedHistoryAbsences.resolves(['$one']);
			const messageIds = rows.map(({ _id }) => _id);
			expect(await call('historyAbsences', { messageIds })).to.deep.equal({ uid: 'me', roomId: '!dm:rc1', events: ['$one'] });
			sinon.assert.calledOnceWithExactly(getEncryptedHistoryAbsences, '!dm:rc1', '@me:rc1', ['$one', '$two']);
			sinon.assert.calledOnceWithMatch(findMessages, 'room', messageIds);
			sinon.assert.notCalled(client);
		});

		it('rejects event probes, user overrides and unbounded batches before reading messages', async () => {
			for (const body of [
				{ eventIds: ['$event'] },
				{ messageIds: ['one'], userId: '@other:rc1' },
				{ messageIds: [] },
				{ messageIds: [{ $ne: null }] },
				{ messageIds: Array.from({ length: 101 }, (_, index) => `m${index}`) },
			])
				expect(await call('historyAbsences', body)).to.equal(400);
			sinon.assert.notCalled(findMessages);
			sinon.assert.notCalled(getEncryptedHistoryAbsences);
		});

		it('requires the current login to have both RC history access and an active Matrix device', async () => {
			const body = { messageIds: ['one'] };
			expect(await request('historyAbsences', body)).to.equal(403);
			canAccessRoomAsync.resolves(false);
			expect(await call('historyAbsences', body)).to.equal(403);
			canAccessRoomAsync.resolves(true);
			status.resolves('pending');
			expect(await call('historyAbsences', body)).to.equal(403);
			status.resolves('active');
			getLatestRoomState.resolves(new Map(state).set('m.room.member:@me:rc1', event({ membership: 'leave' })));
			expect(await call('historyAbsences', body)).to.equal(403);
			sinon.assert.notCalled(findMessages);
			sinon.assert.notCalled(getEncryptedHistoryAbsences);
		});
	});

	describe('enabling Matrix encryption', () => {
		const roomId = room.federation.mrid;
		const bodyParams = { rid: room._id, roomId };
		const enable = () =>
			enableEncryption.call({
				request: { headers: new Headers({ 'x-auth-token': 'test' }) },
				token: 'test',
				userId: account._id,
				user: account,
				bodyParams,
			});
		const clear = { ...room, federation };
		const invite = event({ join_rule: 'invite' });
		let current: typeof state;

		beforeEach(() => {
			current = new Map(state).set('m.room.join_rules:', invite);
			current.delete('m.room.encryption:');
			findRoom.resolves(clear);
			getLatestRoomState.callsFake(async () => new Map(current));
			sendStateEvent.callsFake(async () => {
				current.set('m.room.encryption:', event(encryption));
				return { eventId: '$event' };
			});
			syncRoomEncryption.callsFake(async () => {
				findRoom.resolves(room);
				return room;
			});
		});

		it('only accepts a target room, never a sender, algorithm or disable flag', () => {
			expect(validEnable(bodyParams)).to.equal(true);
			for (const params of [
				{ rid: room._id },
				{ ...bodyParams, encrypted: false },
				{ ...bodyParams, sender: '@peer:hs1' },
				{ ...bodyParams, algorithm: 'other' },
			]) {
				expect(validEnable(params)).to.equal(false);
			}
		});

		it('sends one empty-key Megolm event as the logged-in direct member, projects resolved state and treats retries as success', async () => {
			expect(await enable()).to.deep.equal({ roomId, algorithm: encryption.algorithm });
			sinon.assert.calledOnceWithExactly(sendStateEvent, roomId, 'm.room.encryption', '', encryption, '@me:rc1');
			sinon.assert.calledOnceWithExactly(syncRoomEncryption, roomId, { state: current });
			expect(await enable()).to.deep.equal({ roomId, algorithm: encryption.algorithm });
			sinon.assert.calledOnce(sendStateEvent);
			sinon.assert.notCalled(hasAllPermission);
		});

		it('serializes competing confirmations without sending duplicate state or sharing authorization', async () => {
			const result = { roomId, algorithm: encryption.algorithm };
			expect(await Promise.all([enable(), enable()])).to.deep.equal([result, result]);
			sinon.assert.calledOnce(sendStateEvent);
			sinon.assert.calledTwice(canUserAccessFederation);
		});

		it('does not project encryption when the homeserver denies the member’s power level', async () => {
			sendStateEvent.rejects(Object.create(EventRejectedError.prototype));
			expect(await enable()).to.equal(403);
			sinon.assert.notCalled(syncRoomEncryption);
		});

		it('does not claim success when no matching Rocket.Chat room was updated', async () => {
			syncRoomEncryption.resolves(null);
			expect(await enable()).to.equal(500);
			sinon.assert.calledOnce(sendStateEvent);
		});

		it('requires channel editing and encryption permissions in addition to Matrix membership', async () => {
			findRoom.resolves({ ...clear, t: 'p' });
			hasAllPermission.resolves(false);
			expect(await enable()).to.equal(403);
			sinon.assert.calledOnceWithExactly(hasAllPermission, account._id, ['edit-room', 'toggle-room-e2e-encryption'], room._id);
			sinon.assert.notCalled(sendStateEvent);
			hasAllPermission.resolves(true);
			expect(await enable()).to.deep.equal({ roomId, algorithm: encryption.algorithm });
			sinon.assert.calledOnce(sendStateEvent);
		});

		it('repairs a missing projection without overwriting existing Matrix rotation settings', async () => {
			current.set('m.room.encryption:', event({ ...encryption, rotation_period_msgs: 9 }));
			expect(await enable()).to.deep.equal({ roomId, algorithm: encryption.algorithm });
			sinon.assert.notCalled(sendStateEvent);
			sinon.assert.calledOnceWithExactly(syncRoomEncryption, roomId, { state: current });
		});

		it('refuses disabled federation, ineligible accounts, inactive devices and unaccepted subscriptions', async () => {
			for (const setting of ['Federation_Service_Enabled', 'Federation_Service_Join_Encrypted_Rooms']) {
				settings.set(setting, false);
				expect(await enable()).to.equal(403);
				settings.set(setting, true);
			}
			hasModule.onCall(hasModule.callCount).returns(false);
			expect(await enable()).to.equal(403);
			canUserAccessFederation.onCall(canUserAccessFederation.callCount).resolves(false);
			expect(await enable()).to.equal(403);
			findUser.onCall(findUser.callCount).resolves(null);
			expect(await enable()).to.equal(403);
			status.onCall(status.callCount).resolves('pending');
			expect(await enable()).to.equal(403);
			findSubscription.onCall(findSubscription.callCount).resolves({ status: 'INVITED' });
			expect(await enable()).to.equal(403);
			findSubscription.onCall(findSubscription.callCount).resolves(null);
			expect(await enable()).to.equal(403);
			sinon.assert.notCalled(sendStateEvent);
		});

		it('rejects public, native, ambiguous, archived and remapped rooms, including stale projected encryption', async () => {
			for (const change of [
				{ t: 'c' },
				{ encrypted: true },
				{ federated: false },
				{ usersCount: 3 },
				{ archived: true },
				{ federation: { ...federation, mrid: '!different:rc1' } },
				{ federation: room.federation },
			]) {
				findRoom.resolves({ ...clear, ...change });
				expect(await enable()).to.equal(403);
			}
			findRoom.resolves(clear);
			for (const [key, content] of [
				['m.room.join_rules:', { join_rule: 'public' }],
				['m.room.member:@me:rc1', { membership: 'leave' }],
				['m.room.encryption:', { algorithm: 'other' }],
			] as const) {
				getLatestRoomState.resolves(new Map(current).set(key, event(content)));
				expect(await enable()).to.equal(403);
			}
			sinon.assert.notCalled(sendStateEvent);
			sinon.assert.notCalled(syncRoomEncryption);
		});

		it('protects the room without confirming to an actor who left after Matrix committed the event', async () => {
			sendStateEvent.callsFake(async () => {
				current.set('m.room.encryption:', event(encryption));
				current.set('m.room.member:@me:rc1', event({ membership: 'leave' }));
				return { eventId: '$event' };
			});
			expect(await enable()).to.equal(500);
			sinon.assert.calledOnceWithExactly(syncRoomEncryption, roomId, { state: current });
		});

		it('never projects an event missing from resolved state', async () => {
			sendStateEvent.resolves({ eventId: '$unresolved' });
			expect(await enable()).to.equal(500);
			sinon.assert.notCalled(syncRoomEncryption);
		});
	});

	it('reads only the joined counterpart’s verification controls in an active encrypted direct room', async () => {
		const events = [{ event_id: '$request', type: 'm.room.message', content: { msgtype: 'm.key.verification.request' } }];
		verificationEvents.withArgs('!dm:rc1', '@me:rc1', '@peer:hs1:8448').resolves(events);
		const read = () => call('verificationEvents', {});
		expect(await read()).to.deep.equal({ events });
		expect(await request('verificationEvents', {})).to.equal(403);
		expect(await call('verificationEvents', { peer: '@old:hs2' })).to.equal(403);
		status.resolves('pending');
		expect(await read()).to.equal(403);
		status.resolves('active');
		const alone = new Map(state);
		alone.delete('m.room.member:@peer:hs1:8448');
		getLatestRoomState.resolves(alone);
		expect(await read()).to.equal(403);
		getLatestRoomState.resolves(new Map(state).set('m.room.join_rules:', event({ join_rule: 'invite' })));
		room.t = 'p';
		try {
			expect(await read()).to.equal(403);
		} finally {
			room.t = 'd';
		}
		sinon.assert.calledOnce(verificationEvents);
		sinon.assert.notCalled(client);
	});

	it('authorizes Element compatibility controls against the live login, DM state and send permission at admission', async () => {
		const type = 'm.room.message';
		const content = { msgtype: 'm.key.verification.request', to: '@peer:hs1:8448', from_device: deviceId, methods: ['m.sas.v1'] };
		const body = { type, content, audience, revision };
		const send = () => call('verificationSend', body);
		sendVerificationEvent.callsFake(async (...args: unknown[]) => {
			await (args[7] as (state: unknown) => Promise<void>)(state);
			return '$control';
		});
		expect(await send()).to.deep.equal({ event_id: '$control' });
		sinon.assert.calledWith(sendVerificationEvent, '!dm:rc1', '@me:rc1', deviceId, '@peer:hs1:8448', type, content, revision);
		sinon.assert.calledOnce(validate);
		expect(await request('verificationSend', body)).to.equal(403);
		expect(await call('verificationSend', { ...body, audience: 'stale' })).to.equal(403);
		expect(await call('verificationSend', { ...body, content: 'invalid' })).to.equal(403);
		sinon.assert.calledOnce(sendVerificationEvent);
		const authorize = sendVerificationEvent.firstCall.args[7] as (events: typeof state) => Promise<void>;
		await expect(authorize(new Map(state).set('m.room.member:@me:rc1', { ...member, eventId: '$new' }))).to.be.rejected;
		validate.rejects(new Error('room_is_blocked'));
		await expect(authorize(state)).to.be.rejected;
		validate.resolves();
		findSubscription.resolves({ status: 'banned' });
		await expect(authorize(state)).to.be.rejected;
		findSubscription.resolves({});
		findUser.resolves(null);
		await expect(authorize(state)).to.be.rejected;
		sinon.assert.notCalled(client);
	});

	it('reports unexpected failures as server errors even if they look like validation or denial', async () => {
		const bug = new TypeError('Inactive Matrix device');
		client.rejects(bug);
		expect(await request('sync', {})).to.equal(500);
		sendVerificationEvent.rejects(bug);
		expect(await call('verificationSend', { type: 'm.room.message', content: {}, revision, audience })).to.equal(500);
		validate.rejects(bug);
		expect(await upload()).to.equal(500);
		sinon.assert.notCalled(uploadFile);
	});

	it('maps only explicit request errors to 400 and policy denials to 403', async () => {
		client.rejects(new MatrixError('M_INVALID_PARAM', 'private detail'));
		expect(await request('sync', {})).to.equal(400);
		client.rejects(new MatrixError('M_INVALID_REMOTE_RESPONSE', 'private detail'));
		expect(await call('query', { device_keys: {} })).to.equal(500);
		for (const code of ['M_FORBIDDEN', 'M_INACTIVE_DEVICE', 'M_STALE_REVISION', 'M_INVALID_SENDER'] as const) {
			client.rejects(new MatrixError(code, 'private detail'));
			expect(await request('sync', {})).to.equal(403);
		}
	});

	it('gives unsigned device guidance on preflight and key query without exposing directory details', async () => {
		const unsigned = Object.assign(new Error('private: unsigned PHONE for @peer:hs1'), { code: 'M_UNSIGNED_DEVICE' });
		const expected = { errorType: 'error-matrix-unsigned-device', error: 'Matrix device is not signed by its owner' };
		directoryRevision.rejects(unsigned);
		expect(await call('info', {})).to.deep.equal(expected);
		sinon.assert.notCalled(client);
		client.rejects(unsigned);
		expect(await call('query', { device_keys: { '@peer:hs1:8448': [] } })).to.deep.equal(expected);
		directoryRevision.rejects(new Error('private directory failure'));
		expect(await call('info', {})).to.equal(500);
	});

	it('holds the original audience during a peer outage without authorizing from the cached directory', async () => {
		const offline = Object.assign(new Error('private: remote 502 for @peer:hs1'), { code: 'M_MATRIX_DIRECTORY_UNAVAILABLE' });
		const failure = {
			success: false,
			errorType: 'error-matrix-directory-unavailable',
			error: 'Matrix device directory temporarily unavailable',
		};
		cachedRevision.resolves(revision);
		directoryRevision.rejects(offline);
		expect(await call('info', {})).to.deep.equal({ statusCode: 503, body: { ...failure, matrixAudience: audience } });
		sinon.assert.notCalled(client);
		const changed = new Map(state).set('m.room.member:@peer:hs1:8448', { ...member, eventId: '$rejoined' });
		getLatestRoomState.resolves(changed);
		expect(await call('info', {})).to.deep.equal({
			statusCode: 503,
			body: { ...failure, matrixAudience: matrixAudience(room.federation.mrid, changed, revision) },
		});
		getLatestRoomState.resolves(state);
		client.rejects(offline);
		for (const op of ['query', 'send']) {
			expect(await call(op, { revision, audience })).to.deep.equal({ statusCode: 503, body: failure });
		}
		expect(await call('claim', {})).to.equal(500);
		expect(await call('send', { revision, audience: 'stale' })).to.equal(403);
		status.resolves('revoked');
		expect(await call('info', {})).to.equal(403);
		sinon.assert.calledTwice(cachedRevision);
	});

	it('reports a temporary outage during account-wide device refresh without a room retry grant', async () => {
		const query = () => request('query', { device_keys: { '@peer:hs1:8448': [] } });
		client.rejects(Object.assign(new Error('private: gateway'), { code: 'M_MATRIX_DIRECTORY_UNAVAILABLE' }));
		expect(await query()).to.deep.equal({
			statusCode: 503,
			body: { success: false, errorType: 'error-matrix-directory-unavailable', error: 'Matrix device directory temporarily unavailable' },
		});
		sinon.assert.notCalled(cachedRevision);
		client.rejects(new Error('Invalid or stale Matrix key response'));
		expect(await query()).to.equal(500);
		status.resolves('revoked');
		expect(await query()).to.equal(403);
	});

	it('distinguishes an identity reset from normal retirement only for the current revoked device', async () => {
		const info = () => request('info', {});
		expect(await info()).to.deep.equal({ userId: '@me:rc1', status: 'active' });
		sinon.assert.notCalled(wasIdentityReset);
		status.resolves('revoked');
		wasIdentityReset.resolves(false);
		expect(await info()).to.deep.equal({ userId: '@me:rc1', status: 'revoked' });
		wasIdentityReset.resolves(true);
		expect(await info()).to.deep.equal({ userId: '@me:rc1', status: 'revoked', identityReset: true });
		sinon.assert.alwaysCalledWithExactly(wasIdentityReset, '@me:rc1', deviceId);
	});

	it('accepts only opted-in, content-free failure reports from federation users', async () => {
		const submit = (bodyParams: object) => diagnostic.call({ user: account, bodyParams });
		const flags = { backupStalled: true, decryptFailed: true };
		for (const bad of [
			{},
			{ ...flags, userId: 'private-marker' },
			{ ...flags, error: 'private-marker' },
			{ decryptFailed: 1 },
			{ backupStalled: false },
		]) {
			expect(validReport(bad)).to.equal(false);
		}
		expect(validReport(flags)).to.equal(true);
		expect(validReport({ decryptFailed: true })).to.equal(true);
		expect(await request('info', {})).not.to.have.property('diagnostics');
		expect(await submit(flags)).to.equal(403);
		settings.set('Prometheus_Enabled', true);
		try {
			expect(await request('info', {})).to.have.property('diagnostics', true);
			canUserAccessFederation.resolves(false);
			expect(await submit(flags)).to.equal(403);
			canUserAccessFederation.resolves(true);
			settings.set('Federation_Service_Join_Encrypted_Rooms', false);
			expect(await submit(flags)).to.equal(403);
			settings.set('Federation_Service_Join_Encrypted_Rooms', true);
			expect(await submit(flags)).to.deep.equal({});
			expect(await submit({ decryptFailed: true })).to.deep.equal({});
			const text = await register.metrics();
			expect(text).to.include('rocketchat_matrix_decrypt_failed_reports_total 2');
			expect(text).to.include('rocketchat_matrix_backup_stalled_reports_total 1');
			expect(text).not.to.include('private-marker');
			expect(text).not.to.include(account.emails[0].address);
			expect(text).not.to.match(/^rocketchat_matrix_[a-z_]+[{]/m);
			sinon.assert.notCalled(client);
		} finally {
			settings.delete('Prometheus_Enabled');
		}
	});

	it('syncs an active login without a room or a caller-selected audience', async () => {
		const body = { since: 'token' };
		const page = { tracked_users: ['@me:rc1', '@peer:hs1:8448'], limited: true };
		client.resolves(page);
		expect(await call('sync', body)).to.equal(403);
		for (const state of ['pending', 'unknown', 'revoked']) {
			status.resolves(state);
			expect(await request('sync', body)).to.equal(403);
		}
		status.resolves('active');
		expect(await request('sync', body)).to.deep.equal(page);
		expect(client.calledOnceWith('@me:rc1', matrixDeviceId('test'), 'sync', body, ['@me:rc1'])).to.equal(true);
		expect(client.firstCall.args[5]).to.be.undefined;
	});

	it('rejects upload if the login was retired before or during enrollment', async () => {
		findUser.resolves(null);
		expect(await request('upload', {})).to.equal(403);
		expect(client.called).to.equal(false);
		findUser.onSecondCall().resolves(account);
		expect(await request('upload', {})).to.equal(403);
		expect(client.calledOnce).to.equal(true);
		sinon.assert.alwaysCalledWith(findUser, 'me');
		sinon.assert.calledOnce(retire);
		sinon.assert.alwaysCalledWithExactly(retire, '@me:rc1', deviceId);
	});

	it('binds only room shares to the authenticated account and room, never to fields in the payload', async () => {
		const body = { revision, audience, uid: 'other', rid: 'other' };
		client.resolves({});
		expect(await call('send', body)).to.deep.equal({});
		const { args } = client.firstCall;
		expect(args[6]).to.deep.equal({ uid: 'me', rid: room._id });
		await args[5]();
		findSubscription.resolves({ status: 'banned' });
		await expect(args[5]()).to.be.rejectedWith('Matrix room unavailable');
		expect(await request('controlSend', {})).to.deep.equal({});
		expect(client.lastCall.args[6]).to.be.undefined;
		await client.lastCall.args[5]();
	});

	it('resolves peers without a request and checks fresh roles and verified email on each retry', async () => {
		expect(await checkDelivery(grant)).to.deep.equal(['@me:rc1', '@peer:hs1:8448']);
		const user = canUserAccessFederation.firstCall.args[0];
		expect(user.roles).to.deep.equal(account.roles);
		expect(user.emails).to.deep.equal(account.emails);
		expect(user).not.to.have.property('services');
		findUser.resolves({ ...account, roles: [] });
		canUserAccessFederation.callsFake(async ({ roles }: typeof account) => roles.includes('user'));
		expect(await checkDelivery(grant)).to.equal(false);
	});

	it('rejects a changed grant scope, a ban or a rejoin even if the same two users are present', async () => {
		for (const changed of [
			{ uid: 'other' },
			{ rid: 'other' },
			{ sender: '@other:rc1' },
			{ deviceId: matrixDeviceId('other') },
			{ revision: 'b'.repeat(64) },
			{ audience: 'c'.repeat(64) },
		]) {
			expect(await checkDelivery({ ...grant, ...changed })).to.equal(false);
		}
		findSubscription.onCall(findSubscription.callCount).resolves({ status: 'banned' });
		expect(await checkDelivery(grant)).to.equal(false);
		const peer = 'm.room.member:@peer:hs1:8448';
		getLatestRoomState.resolves(new Map(state).set(peer, event({ membership: 'ban' })));
		expect(await checkDelivery(grant)).to.equal(false);
		getLatestRoomState.resolves(new Map(state).set(peer, { ...member, eventId: '$rejoin' }));
		expect(await checkDelivery(grant)).to.equal(false);
	});

	it('denies expired, renamed and inactive accounts without retiring devices during replay', async () => {
		for (const change of [
			{ services: { resume: { loginTokens: [{ hashedToken: 'test', when: new Date(0) }] } } },
			{ username: 'changed' },
			{ active: false },
		]) {
			findUser.resolves({ ...account, ...change });
			expect(await checkDelivery(grant)).to.equal(false);
		}
		sinon.assert.notCalled(retire);
	});

	it('pauses the transport on setting and license changes without a service restart', () => {
		expect(maySend(true)).to.equal(true);
		settings.set('Federation_Service_Join_Encrypted_Rooms', false);
		expect(maySend(true)).to.equal(false);
		expect(maySend(false)).to.equal(true);
		settings.set('Federation_Service_Enabled', false);
		expect(maySend(false)).to.equal(false);
		settings.set('Federation_Service_Enabled', true);
		settings.set('Federation_Service_Join_Encrypted_Rooms', true);
		hasModule.returns(false);
		expect(maySend(true)).to.equal(false);
		expect(maySend(false)).to.equal(false);
		hasModule.returns(true);
		expect(maySend(true)).to.equal(true);
	});

	it('honors license and federation settings even when a share is already queued', async () => {
		for (const name of ['Federation_Service_Enabled', 'Federation_Service_Join_Encrypted_Rooms']) {
			settings.set(name, false);
			expect(await checkDelivery(grant)).to.equal(false);
			settings.set(name, true);
		}
		hasModule.returns(false);
		expect(await checkDelivery(grant)).to.equal(false);
	});

	it('keeps the grant retryable while settings or the homeserver are still loading', async () => {
		settings.delete('Federation_Service_Enabled');
		await expect(checkDelivery(grant)).to.be.rejectedWith('Matrix settings unavailable');
		settings.set('Federation_Service_Enabled', true);
		getConfig.returns(undefined);
		await expect(checkDelivery(grant)).to.be.rejectedWith('Matrix server unavailable');
	});

	it('propagates temporary authorization failures instead of revoking the grant', async () => {
		for (const lookup of [findUser, canUserAccessFederation, findSubscription, getLatestRoomState]) {
			const failure = new TypeError('temporarily unavailable');
			lookup.onCall(lookup.callCount).rejects(failure);
			await expect(checkDelivery(grant)).to.be.rejectedWith(failure);
		}
		expect(await checkDelivery(grant)).to.deep.equal(['@me:rc1', '@peer:hs1:8448']);
	});

	it('notifies only the exact local account and never includes Matrix data in the stream', async () => {
		findOneByUsername.resolves({ _id: 'rc-user', username: 'me' });
		await wake('@me:remote');
		await wake('@me:remote:rc1');
		await wake('@ME:rc1');
		await wake('@me:rc1');
		findOneByUsername.resolves(null);
		await wake('@deleted:rc1');
		expect(notifyUser.calledOnceWithExactly('rc-user', 'matrix.e2ee')).to.equal(true);
	});

	it('stores opaque bytes with local ownership and reads only that room’s encrypted upload', async () => {
		const result = await upload();
		expect(result)
			.to.have.property('url')
			.match(/^mxc:\/\/rc1\/[a-f0-9]{32}$/);
		const params: IUploadFileParams = uploadFile.firstCall.args[0];
		const { federation } = params;
		expect(federation).to.deep.equal({
			mrid: room.federation.mrid,
			encrypted: true,
			serverName: 'rc1',
			mediaId: federation?.mediaId,
			mxcUri: `mxc://rc1/${federation?.mediaId}`,
		});
		expect(params.userId).to.equal('me');
		expect(params.buffer).to.deep.equal(bytes);
		expect(params.details).to.deep.equal({
			name: `${federation?.mediaId}.bin`,
			type: 'application/octet-stream',
			rid: 'room',
			userId: 'me',
			size: bytes.length,
		});
		const file = await uploadFile.firstCall.returnValue;
		if (!federation) throw new Error('Missing Matrix upload metadata');
		const url = federation.mxcUri;
		expect(result).to.deep.equal({ url });
		for (const wrong of [
			null,
			{ ...file, rid: 'other' },
			{ ...file, complete: false },
			{ ...file, size: limit + 1 },
			...[{ mrid: '!other:rc1' }, { encrypted: false }, { serverName: 'other' }, { mxcUri: remote }, { mediaId: 'other' }].map(
				(fields) => ({ ...file, federation: { ...federation, ...fields } }),
			),
		]) {
			findFile.resolves(wrong);
			expect(await fetchFile(url)).to.equal(403);
		}
		expect(getFileBuffer.called || download.called).to.equal(false);
		findFile.resolves(file);
		getFileBuffer.resolves(bytes);
		await expectBytes(await fetchFile(url));
		expect(findFile.calledWithExactly(federation?.mediaId, 'rc1')).to.equal(true);
	});

	it('preserves the full ciphertext up to the configured byte limit and accepts larger uploads only when unlimited', async () => {
		settings.set('FileUpload_MaxFileSize', limit);
		const payload = Buffer.alloc(limit + 1, 0xff);
		for (const size of [10 * 1024 * 1024 + 1, limit - 1, limit]) {
			const file = payload.subarray(0, size);
			expect(await upload(file, { 'content-length': String(size) })).to.have.property('url');
			expect(uploadFile.lastCall.args[0].buffer.equals(file)).to.equal(true);
		}
		expect(await upload(payload)).to.equal(400);
		settings.set('FileUpload_MaxFileSize', -1);
		expect(await upload(payload)).to.have.property('url');
		expect(uploadFile.callCount).to.equal(4);
	});

	it('limits chunked uploads even without a content length and never stores partial data', async () => {
		settings.set('FileUpload_MaxFileSize', 3);
		const stream = new ReadableStream({
			start(controller) {
				controller.enqueue(bytes.subarray(0, 2));
				controller.enqueue(bytes.subarray(2));
				controller.close();
			},
		});
		expect(await upload(stream)).to.equal(400);
		expect(await upload(bytes, { 'content-length': '2' })).to.equal(400);
		expect(await upload(bytes, { 'content-length': '4' })).to.equal(400);
		expect(await upload(bytes.subarray(0, 2), { 'content-length': '3' })).to.equal(400);
		sinon.assert.notCalled(uploadFile);
	});

	it('does not store an upload when the device is revoked while its body is in flight', async () => {
		const stream = new ReadableStream(
			{
				pull(controller) {
					status.resolves('revoked');
					controller.enqueue(bytes);
					controller.close();
				},
			},
			{ highWaterMark: 0 },
		);
		expect(await upload(stream)).to.equal(403);
		sinon.assert.notCalled(uploadFile);
	});

	it('requires the current login, active device and encrypted membership on both routes', async () => {
		for (const params of [
			{ ...scope, rid: 'other' },
			{ ...scope, deviceId: matrixDeviceId('other') },
		]) {
			expect(await upload(bytes, {}, params)).to.equal(403);
			expect(await fetchFile(remote, bytes.length, params)).to.equal(403);
		}
		findSubscription.resolves({ status: 'banned' });
		expect(await upload()).to.equal(403);
		expect(await fetchFile(remote)).to.equal(403);
		sinon.assert.notCalled(uploadFile);
		sinon.assert.notCalled(download);
	});

	it('fails closed if storage strips the encrypted media marker', async () => {
		uploadFile.resolves({ complete: true, rid: 'room' });
		expect(await upload()).to.equal(500);
	});

	it('refuses disabled, oversized, malformed or metadata-bearing uploads without storing bytes', async () => {
		for (const name of ['FileUpload_Enabled', 'FileUpload_Enabled_Direct', 'E2E_Enable_Encrypt_Files']) {
			settings.set(name, false);
			expect(await upload()).to.equal(403);
			settings.set(name, true);
		}
		expect(validScope(scope)).to.equal(true);
		expect(validScope({ ...scope, name: 'portrait' })).to.equal(false);
		expect(validScope({ rid: room._id })).to.equal(false);
		expect(await upload(Buffer.alloc(0))).to.equal(400);
		expect(await upload(bytes, { 'content-type': 'application/json' })).to.equal(400);
		expect(await upload(bytes, { 'content-encoding': 'gzip' })).to.equal(400);
		for (const cap of [3, 0, -2, NaN]) {
			settings.set('FileUpload_MaxFileSize', cap);
			expect(await upload()).to.equal(400);
			expect(await fetchFile(remote)).to.equal(400);
		}
		sinon.assert.notCalled(download);
		settings.set('FileUpload_MaxFileSize', 4);
		validate.rejects(new PermissionDenied('muted'));
		expect(await upload()).to.equal(403);
		expect(uploadFile.called).to.equal(false);
	});

	it('rejects ambiguous targets and non-joined domains without touching storage or the network', async () => {
		for (const url of [
			`${remote}?q`,
			`${remote}#fragment`,
			`${remote}/child`,
			'mxc://hs1:8448/..',
			'mxc://hs1:8448/a%2Fb',
			'mxc://hs1:8448/abc\\file',
			'mxc://hs1:8448@other/file',
			'https://hs1:8448/file',
			'mxc://hs1:65536/file',
			'mxc://127.1/id',
			'mxc://0x7f000001/id',
			'mxc://host./id',
			'mxc://-host/id',
		]) {
			expect(await fetchFile(url), url).to.equal(400);
		}
		const body = { ...scope, url: remote, size: bytes.length };
		expect(validDownload(body)).to.equal(true);
		expect(validDownload({ ...body, extra: true })).to.equal(false);
		expect(validDownload({ ...body, size: 0 })).to.equal(false);
		for (const url of ['mxc://hs1/file', 'mxc://hs2/file', 'mxc://hs1.evil:8448/file']) expect(await fetchFile(url)).to.equal(403);
		expect(download.called || findFile.called || getFileBuffer.called).to.equal(false);
	});

	it('requires active devices and bounds joined remote media without caching it', async () => {
		status.resolves('pending');
		expect(await upload()).to.equal(403);
		expect(await fetchFile(remote)).to.equal(403);
		expect(download.called).to.equal(false);
		status.resolves('active');
		download.resolves(bytes);
		await expectBytes(await fetchFile(remote));
		expect(download.calledOnceWithExactly('hs1:8448', 'file_1-A', bytes.length)).to.equal(true);
		for (const size of [bytes.length + 1, bytes.length - 1]) {
			expect(await fetchFile(remote, size)).to.equal(500);
		}
		expect(uploadFile.called || findFile.called).to.equal(false);
	});
});
