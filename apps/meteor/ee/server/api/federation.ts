import { randomBytes } from 'node:crypto';

import { FederationMatrix, Upload } from '@rocket.chat/core-services';
import type { IRoomNativeFederated } from '@rocket.chat/core-typings';
import { EventRejectedError, federationSDK, getFederationRoutes, roomIdSchema } from '@rocket.chat/federation-matrix';
import { isMatrixError, MatrixError, type MatrixOperationArgs, type MatrixOperations } from '@rocket.chat/federation-sdk';
import { mountRouter, nodeHandler } from '@rocket.chat/http-router';
import { License } from '@rocket.chat/license';
import { Logger } from '@rocket.chat/logger';
import { Messages, Uploads, Users } from '@rocket.chat/models';
import {
	ajv,
	ajvQuery,
	type MatrixDeviceRequest,
	type MatrixRoomOperations,
	validateBadRequestErrorResponse,
	validateForbiddenErrorResponse,
	validateInternalErrorResponse,
	validateUnauthorizedErrorResponse,
} from '@rocket.chat/rest-typings';

import { MAX_MATRIX_HISTORY_IDS } from '../../../lib/matrixHistory';
import { isMatrixMediaSizeAllowed, parseMatrixMediaUri } from '../../../lib/matrixMedia';
import { API } from '../../../server/api';
import type { TypedOptions, TypedThis } from '../../../server/api/definition';
import { getTrimmedServerVersion } from '../../../server/api/lib/getTrimmedServerVersion';
import { nodeLoggerMiddleware } from '../../../server/api/v1/middlewares/logger';
import { canAccessRoomAsync } from '../../../server/lib/authorization';
import { RoomMessagePermissionError, validateRoomMessagePermissionsAsync } from '../../../server/lib/authorization/canSendMessage';
import { httpApp } from '../../../server/lib/http/httpServer';
import { isMatrixMediaUpload } from '../../../server/lib/media/file-upload/lib/matrixMedia';
import { currentMatrixLogin } from '../../../server/lib/messages/matrixLogin';
import notifications from '../../../server/lib/notifications/core/lib/Notifications';
import { settings } from '../../../server/settings';
import { getLiveMatrixUser, isLiveMatrixDevice } from '../lib/federation/matrixDeviceLifecycle';
import { recordMatrixDiagnostic } from '../lib/federation/matrixMetrics';
import { enrollMatrixDevice, resumeMatrixDevice } from '../lib/federation/matrixResume';
import { getSubscribedMatrixRoom, matrixDeliveryEnabled, matrixDirectoryOutage } from './matrixDelivery';
import {
	binaryMatrixMedia,
	isMatrixMediaDownload,
	isMatrixMediaScope,
	readMatrixMedia,
	type MatrixMediaDownload,
	type MatrixMediaScope,
} from './matrixDeviceMedia';
import { findMatrixQuote, isMatrixQuoteRequest } from './matrixDeviceQuote';
import { isMatrixReceiptRequest, matrixDeliveryStatus } from './matrixDeviceReceipt';
import {
	canManageMatrixKeys,
	isCurrentMatrixShare,
	isMatrixDeviceRequest,
	isMatrixResetRequest,
	matrixAudience,
	matrixDeviceOwner,
	permittedMatrixOperation,
	resolveMatrixDeviceRoom,
} from './matrixDeviceRoom';
import { isMatrixDiagnosticReport } from './matrixDiagnostics';
import { enableMatrixEncryption } from './matrixEnable';

const logger = new Logger('FederationRoutes');

API.v1.get(
	'/federation/matrixIds.verify',
	{
		summary: 'Verify Matrix IDs',
		tags: ['Federation'],
		authRequired: true,
		query: ajvQuery.compile<{
			matrixIds: string[];
		}>({
			type: 'object',
			properties: {
				matrixIds: { type: 'array', items: { type: 'string' }, description: 'Matrix IDs to verify.' },
			},
		}),
		response: {
			200: ajv.compile<{
				results: { [key: string]: string };
			}>({
				type: 'object',
				properties: {
					results: { type: 'object', additionalProperties: { type: 'string' } },
				},
			}),
		},
	},
	async function () {
		const { matrixIds } = this.queryParams;
		return API.v1.success({
			results: await FederationMatrix.verifyMatrixIds(matrixIds),
		});
	},
);

const matrixChangelog = `### Changelog
| Version | Description |
| ------- | ----------- |
| 9.3.0   | Added |
`;

const matrixDeviceOptions = {
	tags: ['Federation'] as const,
	description: matrixChangelog,
	authRequired: true,
	license: ['federation'],
	response: {
		200: ajv.compile<{ success: true; result: Record<string, unknown> }>({
			type: 'object',
			properties: { success: { const: true }, result: { type: 'object' } },
			required: ['success', 'result'],
			additionalProperties: false,
		}),
		400: validateBadRequestErrorResponse,
		401: validateUnauthorizedErrorResponse,
		403: validateForbiddenErrorResponse,
		500: validateInternalErrorResponse,
		503: ajv.compile<{ success: false; error: string; errorType: string; matrixAudience?: string }>({
			type: 'object',
			properties: {
				success: { const: false },
				error: { type: 'string' },
				errorType: { const: 'error-matrix-directory-unavailable' },
				matrixAudience: { type: 'string', pattern: '^[a-f0-9]{64}$' },
			},
			required: ['success', 'error', 'errorType'],
			additionalProperties: false,
		}),
	},
} satisfies TypedOptions;

type MatrixDeviceContext = Pick<TypedThis<typeof matrixDeviceOptions>, 'request' | 'token' | 'user' | 'userId' | 'twoFactorChecked'>;

async function mediaAccess(login: MatrixDeviceContext, { deviceId, rid }: MatrixMediaScope, op: 'uploadMedia' | 'downloadMedia') {
	const owner = await matrixLoginOwner(login, deviceId);
	if (!owner || !settings.get('Federation_Service_Join_Encrypted_Rooms')) return;
	const room = await getSubscribedMatrixRoom(rid, login.userId);
	if (room?.federation.encryption?.algorithm !== 'm.megolm.v1.aes-sha2') return;
	const state = await federationSDK.getLatestRoomState(roomIdSchema.parse(room.federation.mrid));
	const context = resolveMatrixDeviceRoom(owner.userId, room, state, op);
	if (!context?.encryption || (await federationSDK.e2ee.status(owner.userId, deviceId)) !== 'active') return;
	return { room, peers: context.peers, serverName: owner.serverName };
}

async function uploadMatrixMedia(login: MatrixDeviceContext, scope: MatrixMediaScope) {
	const access = await mediaAccess(login, scope, 'uploadMedia');
	if (!access) return API.v1.forbidden();
	const { room, serverName } = access;
	if (
		!settings.get('FileUpload_Enabled') ||
		!settings.get('E2E_Enable_Encrypt_Files') ||
		(room.t === 'd' && !settings.get('FileUpload_Enabled_Direct'))
	)
		return API.v1.forbidden();

	await validateRoomMessagePermissionsAsync(room, login.user);
	const buffer = await readMatrixMedia(login.request, settings.get<number>('FileUpload_MaxFileSize'));
	if (!buffer || !isMatrixMediaSizeAllowed(buffer.length, settings.get<number>('FileUpload_MaxFileSize'))) {
		return API.v1.failure('Invalid Matrix media');
	}
	// A long transfer may outlive the sender's membership or device.
	const fresh = await mediaAccess(login, scope, 'uploadMedia');
	if (!fresh || fresh.room.federation.mrid !== room.federation.mrid || fresh.serverName !== serverName) return API.v1.forbidden();
	await validateRoomMessagePermissionsAsync(fresh.room, login.user);

	const mediaId = randomBytes(16).toString('hex');
	const mxcUri = `mxc://${serverName}/${mediaId}`;
	const { mrid } = room.federation;
	const { userId } = login;
	const file = await Upload.uploadFile({
		userId,
		buffer,
		details: { name: `${mediaId}.bin`, type: 'application/octet-stream', size: buffer.length, rid: room._id, userId },
		federation: { encrypted: true, serverName, mediaId, mxcUri, mrid },
	});
	if (!file.complete || file.rid !== room._id || file.federation?.mxcUri !== mxcUri || !isMatrixMediaUpload(file, mrid)) {
		return API.v1.internalError('Matrix media storage failed');
	}
	return API.v1.success({ result: { url: mxcUri } });
}

async function downloadMatrixMedia(login: MatrixDeviceContext, body: MatrixMediaDownload) {
	const uri = parseMatrixMediaUri(body.url);
	if (!uri || !isMatrixMediaSizeAllowed(body.size, settings.get<number>('FileUpload_MaxFileSize')))
		return API.v1.failure('Invalid Matrix media');
	const access = await mediaAccess(login, body, 'downloadMedia');
	if (!access) return API.v1.forbidden();
	const { room, peers, serverName: local } = access;
	const { serverName, mediaId } = uri;
	let buffer: Buffer | null;
	if (serverName === local) {
		const file = await Uploads.findByFederationMediaIdAndServerName(mediaId, serverName);
		if (
			!file?.complete ||
			file.rid !== room._id ||
			file.size !== body.size ||
			file.federation?.mxcUri !== body.url ||
			!isMatrixMediaUpload(file, room.federation.mrid)
		)
			return API.v1.forbidden();
		buffer = await Upload.getFileBuffer({ file });
	} else {
		if (!peers.some((peer) => peer.slice(peer.indexOf(':') + 1) === serverName)) return API.v1.forbidden();
		buffer = await federationSDK.downloadFromRemoteServer(serverName, mediaId, body.size);
	}
	if (buffer?.length !== body.size) return API.v1.internalError('Invalid Matrix media size');
	return binaryMatrixMedia(buffer);
}

const isHistoryBatch = ajv.compile<{ messageIds: string[] }>({
	type: 'object',
	properties: {
		messageIds: {
			type: 'array',
			items: { type: 'string', minLength: 1, maxLength: 255 },
			minItems: 1,
			maxItems: MAX_MATRIX_HISTORY_IDS,
			uniqueItems: true,
		},
	},
	required: ['messageIds'],
	additionalProperties: false,
});

async function historyAbsences(
	login: MatrixDeviceContext,
	room: IRoomNativeFederated,
	userId: string,
	body: MatrixRoomOperations['historyAbsences']['body'],
) {
	if (!isHistoryBatch(body)) return API.v1.failure('Invalid Matrix history request');
	if (!(await canAccessRoomAsync(room, login.user))) return API.v1.forbidden();

	const rows = await Messages.findByRoomIdAndMessageIds(room._id, body.messageIds, {
		readPreference: 'primary',
		projection: { 'rid': 1, 't': 1, '_hidden': 1, 'private': 1, 'content.algorithm': 1, 'federation.eventId': 1 },
	}).toArray();
	const ids: string[] = [];
	for (const row of rows) {
		if (row.rid !== room._id || row._hidden || row.private || row.t !== 'e2e' || row.content?.algorithm !== 'm.megolm.v1.aes-sha2')
			continue;
		if (typeof row.federation?.eventId === 'string' && row.federation.eventId.startsWith('$')) ids.push(row.federation.eventId);
	}
	const roomId = room.federation.mrid;
	const events = ids.length ? await federationSDK.getEncryptedHistoryAbsences(roomId, userId, ids) : [];
	return API.v1.success({ result: { uid: login.userId, roomId, events } });
}

function matrixRoomRevision(op: 'info' | 'readInfo', peers: string[]) {
	return op === 'info' ? federationSDK.e2ee.revision(peers) : federationSDK.e2ee.cachedRevision(peers);
}

async function roomInfo(
	context: NonNullable<ReturnType<typeof resolveMatrixDeviceRoom>>,
	state: Parameters<typeof matrixAudience>[1],
	op: 'info' | 'readInfo',
) {
	try {
		const deviceRevision = await matrixRoomRevision(op, context.peers);
		const audience = matrixAudience(context.roomId, state, deviceRevision);
		return API.v1.success({ result: { ...context, deviceRevision, audience } });
	} catch (error) {
		const outage = op === 'info' && matrixDirectoryOutage(error);
		if (!outage) return matrixDeviceFailure(error, 'Matrix device list unavailable');
		// Pin the intended audience during an outage. A cached revision must never authorize encryption.
		const cached = await federationSDK.e2ee.cachedRevision(context.peers);
		return { statusCode: 503, body: { success: false, ...outage, matrixAudience: matrixAudience(context.roomId, state, cached) } } as const;
	}
}

function matrixDeviceFailure(error: unknown, fallback: string) {
	if (error instanceof RoomMessagePermissionError || error instanceof EventRejectedError) return API.v1.forbidden();
	if (isMatrixError(error)) {
		switch (error.code) {
			case 'M_INVALID_REMOTE_RESPONSE':
				return API.v1.internalError(fallback);
			case 'M_INVALID_PARAM':
			case 'M_TRANSACTION_CONFLICT':
			case 'M_RECEIPT_CONFLICT':
				return API.v1.failure('Invalid Matrix device request');
			case 'M_TRANSACTION_CANCELLED':
			case 'M_FORBIDDEN':
			case 'M_INACTIVE_DEVICE':
			case 'M_STALE_REVISION':
			case 'M_INVALID_SENDER':
				return API.v1.forbidden();
		}
	}
	if (error instanceof Error && 'code' in error && error.code === 'M_UNSIGNED_DEVICE') {
		return API.v1.failure({ error: 'Matrix device is not signed by its owner', errorType: 'error-matrix-unsigned-device' });
	}
	return API.v1.internalError(fallback);
}

async function matrixVerification(
	login: MatrixDeviceContext,
	rid: string,
	deviceId: string,
	{ userId, roomId, peers }: { userId: string; roomId: string; peers: string[] },
	request: Extract<MatrixDeviceRequest, { op: 'verificationEvents' | 'verificationSend' }>,
	state: Parameters<typeof matrixAudience>[1],
) {
	const { op, body } = request;
	const [first, second] = peers;
	const peer = first === userId ? second : first;
	if (op === 'verificationEvents') {
		if (Object.keys(body).length) return API.v1.forbidden();
		const events = await federationSDK.e2ee.verificationEvents(roomId, userId, peer);
		return API.v1.success({ result: { events } });
	}

	const { type, content, revision } = body;
	if (
		typeof type !== 'string' ||
		typeof revision !== 'string' ||
		!isCurrentMatrixShare(roomId, state, body) ||
		!content ||
		typeof content !== 'object' ||
		Array.isArray(content) ||
		Object.keys(body).length !== 4
	)
		return API.v1.forbidden();

	try {
		const eventId = await federationSDK.sendVerificationEvent(roomId, userId, deviceId, peer, type, content, revision, async (admitted) => {
			const [user, room] = await Promise.all([
				getLiveMatrixUser(login.userId, userId, deviceId),
				getSubscribedMatrixRoom(rid, login.userId),
			]);
			if (
				!user ||
				!room ||
				!matrixDeliveryEnabled() ||
				!(await FederationMatrix.canUserAccessFederation(user)) ||
				resolveMatrixDeviceRoom(userId, room, admitted, op)?.roomId !== roomId ||
				!isCurrentMatrixShare(roomId, admitted, body)
			) {
				throw new MatrixError('M_FORBIDDEN', 'Matrix verification authorization changed');
			}
			await validateRoomMessagePermissionsAsync(room, user);
		});
		return API.v1.success({ result: { event_id: eventId } });
	} catch (error) {
		return matrixDeviceFailure(error, 'Matrix verification unavailable');
	}
}

type DeviceAction =
	| MatrixDeviceRequest
	| {
			deviceId: string;
			op: 'resetIdentity';
			body: MatrixOperations['resetIdentity']['body'];
			rid?: never;
	  };

async function matrixLoginOwner(login: MatrixDeviceContext, deviceId: string) {
	if (!License.hasModule('federation') || !settings.get('Federation_Service_Enabled')) return;
	const token = login.request.headers.get('x-auth-token') ? login.token : undefined;
	const serverName = federationSDK.getConfig('serverName');
	if (!token || !(await FederationMatrix.canUserAccessFederation(login.user))) return;
	const current = await currentMatrixLogin(login.userId, token);
	if (!current || current.username !== login.user.username) return;
	const userId = matrixDeviceOwner(current.username, serverName, current.deviceId, deviceId);
	if (!userId || (current.login.matrixDevice && current.login.matrixDevice.userId !== userId)) return;
	return { current, userId, token, serverName };
}

async function matrixDeviceAction(login: MatrixDeviceContext, request: DeviceAction) {
	const { deviceId, op } = request;
	const owner = await matrixLoginOwner(login, deviceId);
	if (!owner) return API.v1.forbidden();
	const { userId, current, token } = owner;

	if (request.rid === undefined) {
		if (!settings.get('Federation_Service_Join_Encrypted_Rooms')) return API.v1.forbidden();
		const status = await federationSDK.e2ee.status(userId, deviceId);
		if (request.op === 'info') {
			if (status === 'active') await enrollMatrixDevice(login.userId, token, userId, current);
			const identityReset = status === 'revoked' && (await federationSDK.e2ee.wasIdentityReset(userId, deviceId));
			return API.v1.success({
				result: {
					userId,
					status,
					...(identityReset && { identityReset: true }),
					...(settings.get<boolean>('Prometheus_Enabled') && { diagnostics: true }),
				},
			});
		}
		// A disabled workspace second factor must never authorize an identity change.
		const stepUp =
			op === 'resetIdentity'
				? { enabled: settings.get<boolean>('Accounts_TwoFactorAuthentication_Enabled'), checked: login.twoFactorChecked }
				: undefined;
		if (!canManageMatrixKeys(status, op, stepUp)) return API.v1.forbidden();
		return runDeviceOperation(login, userId, request, [userId], current);
	}
	return runRoomOperation(login, userId, request);
}

async function runRoomOperation(login: MatrixDeviceContext, userId: string, request: Extract<MatrixDeviceRequest, { rid: string }>) {
	const { rid, deviceId } = request;
	const room = await getSubscribedMatrixRoom(rid, login.userId);
	if (!room) return API.v1.forbidden();
	const state = await federationSDK.getLatestRoomState(roomIdSchema.parse(room.federation.mrid));
	const context = resolveMatrixDeviceRoom(userId, room, state, request.op);
	if (!context) return API.v1.forbidden();
	if (!context.encryption) return API.v1.success({ result: context });
	if (!settings.get('Federation_Service_Join_Encrypted_Rooms') || (await federationSDK.e2ee.status(userId, deviceId)) !== 'active') {
		return API.v1.forbidden();
	}
	switch (request.op) {
		case 'historyAbsences':
			return historyAbsences(login, room, userId, request.body);
		case 'delivery': {
			if (!isMatrixReceiptRequest(request.body)) return API.v1.failure('Invalid Matrix delivery request');
			if (room.federation.encryption?.algorithm !== 'm.megolm.v1.aes-sha2' || !(await canAccessRoomAsync(room, login.user))) {
				return API.v1.forbidden();
			}
			const status = await matrixDeliveryStatus(room, login.user, userId, deviceId, request.body);
			return API.v1.success({ result: { status } });
		}
		case 'quote': {
			if (!isMatrixQuoteRequest(request.body)) return API.v1.failure('Invalid Matrix quote request');
			if (room.federation.encryption?.algorithm !== 'm.megolm.v1.aes-sha2' || !(await canAccessRoomAsync(room, login.user))) {
				return API.v1.forbidden();
			}
			const message = await findMatrixQuote(room, userId, request.body.eventId);
			return API.v1.success({ result: { message } });
		}
		case 'verificationEvents':
		case 'verificationSend':
			return matrixVerification(login, rid, deviceId, context, request, state);
		case 'info':
		case 'readInfo':
			return roomInfo(context, state, request.op);
		case 'send':
			if (!isCurrentMatrixShare(context.roomId, state, request.body)) return API.v1.forbidden();
			break;
	}
	return runDeviceOperation(login, userId, request, context.peers);
}

// Only a definitive denial invalidates a queued share. Failed reads must propagate so the SDK can retry.
async function checkMatrixKeyDelivery(uid: string, rid: string, sender: string, deviceId: string, share: Record<string, unknown>) {
	if (!matrixDeliveryEnabled()) return 'Matrix login unavailable';
	const user = await getLiveMatrixUser(uid, sender, deviceId);
	if (!user || !(await FederationMatrix.canUserAccessFederation(user))) return 'Matrix login unavailable';

	const room = await getSubscribedMatrixRoom(rid, uid);
	if (!room) return 'Matrix room unavailable';
	const state = await federationSDK.getLatestRoomState(roomIdSchema.parse(room.federation.mrid));
	const context = resolveMatrixDeviceRoom(sender, room, state, 'send');
	if (!context || !isCurrentMatrixShare(context.roomId, state, share)) return 'Matrix audience changed';
	return context.peers;
}

async function authorizeMatrixDelivery(
	login: MatrixDeviceContext,
	userId: string,
	deviceId: string,
	body: Record<string, unknown>,
	rid?: string,
) {
	if (rid !== undefined) {
		const result = await checkMatrixKeyDelivery(login.userId, rid, userId, deviceId, body);
		if (typeof result === 'string') throw new MatrixError('M_FORBIDDEN', result);
		return;
	}
	if (
		!matrixDeliveryEnabled() ||
		!(await isLiveMatrixDevice(login.userId, userId, deviceId)) ||
		!(await FederationMatrix.canUserAccessFederation(login.user))
	)
		throw new MatrixError('M_FORBIDDEN', 'Matrix login unavailable');
}

async function runDeviceOperation(
	login: MatrixDeviceContext,
	userId: string,
	request: Extract<DeviceAction, { op: keyof MatrixOperations }>,
	peers: string[],
	current?: NonNullable<Awaited<ReturnType<typeof currentMatrixLogin>>>,
) {
	const { deviceId, op, body, rid } = request;
	const { userId: uid } = login;
	try {
		const authorize = op === 'send' || op === 'controlSend' ? () => authorizeMatrixDelivery(login, userId, deviceId, body, rid) : undefined;
		const binding = op === 'send' && rid !== undefined ? { uid, rid } : undefined;
		// Destructuring into positional arguments loses the correlation guaranteed by DeviceAction.
		const args = [op, body, peers, authorize, binding] as MatrixOperationArgs;
		const result = await federationSDK.e2ee.client(userId, deviceId, ...args);
		if (op === 'revoke') await Users.removeSuspendedMatrixDevice(uid, body.deviceId);
		if (op === 'upload') {
			if (current && login.token && body.device_keys) await enrollMatrixDevice(uid, login.token, userId, current);
			if (!(await isLiveMatrixDevice(uid, userId, deviceId))) return API.v1.forbidden();
		}
		return API.v1.success({ result });
	} catch (error) {
		const outage = (op === 'query' || (op === 'send' && rid !== undefined)) && matrixDirectoryOutage(error);
		if (outage) return { statusCode: 503, body: { success: false, ...outage } } as const;
		return matrixDeviceFailure(error, 'Matrix device operation failed');
	}
}

API.v1.post(
	'federation.e2ee.media.upload',
	{
		...matrixDeviceOptions,
		summary: 'Upload Encrypted Matrix Media',
		description: `Send encrypted bytes with the room and device IDs in the query. The workspace file size limit applies.\n\n${matrixChangelog}`,
		query: isMatrixMediaScope,
		bodyContentType: 'application/octet-stream',
		bodySchema: { type: 'string', format: 'binary' },
	},
	async function action() {
		try {
			return await uploadMatrixMedia(this, this.queryParams);
		} catch (error) {
			return matrixDeviceFailure(error, 'Matrix media upload failed');
		}
	},
);

API.v1.post(
	'federation.e2ee.media.download',
	{
		...matrixDeviceOptions,
		summary: 'Download Encrypted Matrix Media',
		description: `Retrieve the encrypted bytes for a Matrix media URI and the exact size from the message.\n\n${matrixChangelog}`,
		body: isMatrixMediaDownload,
		response: {
			...matrixDeviceOptions.response,
			200: ajv.compile<ReadableStream<Uint8Array>>({ contentMediaType: 'application/octet-stream' }),
		},
		responseContentType: { 200: 'application/octet-stream' },
	},
	async function action() {
		try {
			return await downloadMatrixMedia(this, this.bodyParams);
		} catch (error) {
			return matrixDeviceFailure(error, 'Matrix media download failed');
		}
	},
);

API.v1.post(
	'federation.e2ee',
	{
		...matrixDeviceOptions,
		summary: 'Manage Matrix Encryption',
		description: `Use the dedicated binary media routes for uploads and downloads.\n\n${matrixChangelog}`,
		body: isMatrixDeviceRequest,
	},
	async function action() {
		const { rid, op } = this.bodyParams;
		if (!permittedMatrixOperation(op, rid)) return API.v1.forbidden();
		return matrixDeviceAction(this, this.bodyParams);
	},
);

API.v1.post(
	'federation.e2ee.resume',
	{
		...matrixDeviceOptions,
		summary: 'Resume a Matrix Device',
		body: ajv.compile<{ deviceId: string; signature: string }>({
			type: 'object',
			properties: {
				deviceId: { type: 'string', pattern: '^RC[0-9a-f]{32}$' },
				signature: { type: 'string', pattern: '^[A-Za-z0-9+/]{86}$' },
			},
			required: ['deviceId', 'signature'],
			additionalProperties: false,
		}),
	},
	async function action() {
		const { username } = this.user;
		const serverName = federationSDK.getConfig('serverName');
		if (
			!this.request.headers.get('x-auth-token') ||
			!this.token ||
			!matrixDeliveryEnabled() ||
			!serverName ||
			!username ||
			username.startsWith('@') ||
			username.includes(':') ||
			!(await FederationMatrix.canUserAccessFederation(this.user))
		) {
			return API.v1.forbidden();
		}
		const { deviceId, signature } = this.bodyParams;
		const resumed = await resumeMatrixDevice(this.userId, this.token, `@${username}:${serverName}`, deviceId, signature);
		return API.v1.success({ result: { resumed } });
	},
);

API.v1.post(
	'federation.e2ee.enable',
	{
		...matrixDeviceOptions,
		summary: 'Enable Matrix Room Encryption',
		body: ajv.compile<{ rid: string; roomId: string }>({
			type: 'object',
			properties: { rid: { type: 'string', minLength: 1 }, roomId: { type: 'string', minLength: 1 } },
			required: ['rid', 'roomId'],
			additionalProperties: false,
		}),
	},
	async function action() {
		if (!this.request.headers.get('x-auth-token') || !this.token) return API.v1.forbidden();
		const result = await enableMatrixEncryption(this.userId, this.user.username, this.token, this.bodyParams);
		if (result === 'forbidden') return API.v1.forbidden();
		if (result === 'unconfirmed') return API.v1.internalError('Could not confirm Matrix room encryption');
		return API.v1.success({ result });
	},
);

API.v1.post(
	'federation.e2ee.diagnostics',
	{
		...matrixDeviceOptions,
		summary: 'Report Matrix Encryption Diagnostics',
		body: isMatrixDiagnosticReport,
		rateLimiterOptions: { numRequestsAllowed: 5, intervalTimeInMS: 60_000 },
	},
	async function action() {
		if (!settings.get('Prometheus_Enabled') || !matrixDeliveryEnabled() || !(await FederationMatrix.canUserAccessFederation(this.user))) {
			return API.v1.forbidden();
		}
		recordMatrixDiagnostic(this.bodyParams);
		return API.v1.success({ result: {} });
	},
);

API.v1.post(
	'federation.e2ee.reset',
	{
		...matrixDeviceOptions,
		summary: 'Reset Matrix Encryption Identity',
		body: isMatrixResetRequest,
		twoFactorRequired: true,
		twoFactorOptions: { requireSecondFactor: true, disableRememberMe: true },
	},
	async function action() {
		const { deviceId, body } = this.bodyParams;
		return matrixDeviceAction(this, { deviceId, op: 'resetIdentity', body });
	},
);

async function notifyMatrixDevice(userId: string): Promise<void> {
	const separator = userId.indexOf(':');
	if (!userId.startsWith('@') || separator < 2 || userId.slice(separator + 1) !== federationSDK.getConfig('serverName')) return;
	const username = userId.slice(1, separator);
	try {
		const user = await Users.findOneByUsername(username, { projection: { _id: 1, username: 1 } });
		if (user?.username === username) notifications.notifyUser(user._id, 'matrix.e2ee');
	} catch {
		logger.warn('Failed to notify a Matrix account of pending updates');
	}
}

export async function registerFederationRoutes(): Promise<void> {
	try {
		const routes = getFederationRoutes(getTrimmedServerVersion());

		const logRequest = nodeHandler(nodeLoggerMiddleware(logger));
		httpApp.use(`${routes.matrix.base}/*`, logRequest);
		httpApp.use(`${routes.wellKnown.base}/*`, logRequest);
		httpApp.use(`${routes.matrixRTC.base}/*`, logRequest);
		mountRouter(httpApp, routes.matrix);
		mountRouter(httpApp, routes.wellKnown);
		mountRouter(httpApp, routes.matrixRTC);
		federationSDK.e2ee.onWake(notifyMatrixDevice);
		federationSDK.e2ee.onKeyDelivery(
			async (grant) => {
				const result = await checkMatrixKeyDelivery(grant.uid, grant.rid, grant.sender, grant.deviceId, grant);
				return typeof result === 'string' ? false : result;
			},
			(encrypted) =>
				License.hasModule('federation') &&
				settings.get<boolean>('Federation_Service_Enabled') &&
				(!encrypted || settings.get<boolean>('Federation_Service_Join_Encrypted_Rooms')),
		);
	} catch (error) {
		logger.error({ msg: '[Federation] Failed to register routes:', err: error });
		throw error;
	}
}
