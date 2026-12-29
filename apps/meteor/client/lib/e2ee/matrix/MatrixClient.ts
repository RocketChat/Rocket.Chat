import { Base64 } from '@rocket.chat/base64';
import type { IEncryptedContentFederation, IMatrixRoomEncryption, IRoom } from '@rocket.chat/core-typings';
import type { MatrixDeviceRequest, MatrixDeviceResult, MatrixDiagnosticReport, OperationParams } from '@rocket.chat/rest-typings';
import { t } from 'i18next';

import { MEGOLM_ALGORITHM } from '../../../../lib/isMatrixEncryptedMessage';
import type { MatrixHistoryAbsences } from '../../../../lib/matrixHistory';
import { isMatrixMediaSizeAllowed } from '../../../../lib/matrixMedia';
import { Messages } from '../../../stores/Messages';
import { Rooms } from '../../../stores/Rooms';
import { clearMatrixOutbox, type MatrixDelivery } from '../../chats/matrixOutbox';
import { onClientMessageReceived } from '../../onClientMessageReceived';
import { getLiveLoginToken, getStoredItem, setStoredItem, STORAGE_KEYS, subscribeStoredItem } from '../../sdk/storage';
import { sdk } from '../../SDKClient';
import { settings } from '../../settings';
import { MatrixDevice, type MatrixDeviceList, MissingRoomKeyError } from './MatrixDevice';
import { configureMatrixDiagnostics, reportMatrixFailure } from './MatrixDiagnostics';
import { MatrixDirectoryUnavailableError, MatrixRoomKeyDeniedError, matrixFailure, type MatrixMessage } from './MatrixFailures';
import { alertMatrixIdentity } from './MatrixIdentity';
import { isMatrixLoginParked, retireMatrixLogin, retirementKey } from './MatrixLogin';
import { MatrixMediaError, openMatrixMedia, prepareMatrixMedia, type MatrixMediaContent } from './MatrixMedia';
import type { OutboxScope } from './MatrixOutboxJournal';
import { postOutboxText, restoreOutbox, type OutboxSession } from './MatrixOutboxTransport';
import { MatrixOwner, type DeviceContext } from './MatrixOwner';
import { clearMatrixQuotes, refreshMatrixQuotes, startMatrixQuoteCache } from './MatrixQuoteCache';
import type { MatrixRecoveryProof } from './MatrixRecovery';
import type { DeviceCall, DeviceOperations } from './MatrixRequest';
import { resolveLoginDevice } from './MatrixResume';
import { matrixResetLock } from './MatrixStorage';
import { MatrixStream } from './MatrixStream';
import { matrixReplyTarget, matrixThreadTarget } from './MatrixThread';
import { updateMatrixThreadCache } from './MatrixThreadCache';
import { notifyMatrixRecoveryChanged } from './MatrixUse';
import type { VerificationAction } from './MatrixVerification';
import { onMatrixWake, wakeMatrix } from './MatrixWake';

export type { MatrixDeviceList };
export type { VerificationAction, VerificationState } from './MatrixVerification';

export class MatrixDeviceRevokedError extends Error {
	constructor(readonly identityReset = false) {
		super('Matrix device revoked');
	}
}

const REVISION = /^[a-f0-9]{64}$/;
const BINARY = 'application/octet-stream';

export const matrixMediaLimit = () => settings.peek<number>('FileUpload_MaxFileSize') ?? 0;

export type MatrixSendAttempt = {
	replyTo?: string;
	replyCurrent?: () => boolean;
	thread?: { tmid: string; root: string; previous: string; tshow: boolean; current: () => boolean };
	onEditPost?: (sessionId: string, ciphertext: string) => void;
	delivery?: MatrixDelivery;
	checkText?: () => void;
	media?: MatrixMediaContent;
	refused?: OperationParams<'POST', '/v1/chat.sendMessage'>;
	recovery?: { stopped: Promise<never>; check: () => void; beforePost: () => void };
};

type Context = {
	rid: string;
	deviceId: string;
	deviceRevision: string;
	audience: string;
	userId: string;
	roomId: string;
	peers: string[];
	membership?: string;
	encryption: IMatrixRoomEncryption;
	attempt?: MatrixSendAttempt;
};

async function getDeviceId(): Promise<string> {
	const token = getLiveLoginToken();
	if (!token) throw new Error('Matrix device requires an active login');
	const encoder = new TextEncoder();
	const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
	const tokenHash = btoa(String.fromCharCode(...(await hash(token))));
	const digest = await hash(`matrix-device:${tokenHash}`);
	const loginId = `RC${Array.from(digest.subarray(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
	return resolveLoginDevice(token, loginId);
}

function directoryUnavailable(error: unknown): error is { matrixAudience?: unknown } {
	return !!error && typeof error === 'object' && 'errorType' in error && error.errorType === 'error-matrix-directory-unavailable';
}

async function request<T extends MatrixDeviceRequest>(params: T): Promise<MatrixDeviceResult<T>> {
	const { rid, op } = params;
	const { result } = await sdk.rest.post('/v1/federation.e2ee', params).catch((error: unknown) => {
		if (rid && directoryUnavailable(error)) {
			if (op === 'info' && typeof error.matrixAudience === 'string' && REVISION.test(error.matrixAudience)) {
				throw new MatrixDirectoryUnavailableError(error.matrixAudience);
			}
			if (op === 'query' || op === 'send') throw new MatrixDirectoryUnavailableError();
		}
		if (error && typeof error === 'object' && 'errorType' in error) {
			if (error.errorType === 'error-matrix-unsigned-device') throw new Error('Matrix device is not signed by its owner');
			if (rid && (op === 'query' || op === 'claim' || op === 'send') && error.errorType === 'error-forbidden') {
				throw new MatrixRoomKeyDeniedError();
			}
		}
		throw error;
	});
	return result as MatrixDeviceResult<T>;
}

function deviceRequest<Call extends DeviceCall>(
	deviceId: string,
	current: () => DeviceContext,
	call: Call,
): Promise<DeviceOperations[Call[0]]['result']>;
async function deviceRequest(deviceId: string, current: () => DeviceContext, [op, body]: DeviceCall) {
	if (op === 'verificationEvent') return sendVerificationEvent(current(), body);
	if (op === 'send' || op === 'verificationSend' || op === 'verificationEvents') {
		const { rid, deviceRevision: revision, audience } = current();
		if (!rid) throw new Error('Missing Matrix room');
		if (op === 'verificationEvents') return request({ rid, deviceId, op, body });
		if (!revision || !audience) throw new Error('Missing Matrix room authorization');
		const authorized = { ...body, revision, audience };
		return request({ rid, deviceId, op, body: authorized } as Extract<MatrixDeviceRequest, { op: typeof op }>);
	}
	const rid = op === 'query' || op === 'claim' ? current().rid : undefined;
	return request({ ...(rid !== undefined && { rid }), deviceId, op, body } as Extract<MatrixDeviceRequest, { op: typeof op }>);
}

export const isPrivateMatrixRoom = (room: IRoom) => room.federated === true && (room.t === 'd' || room.t === 'p');

// A projection may lag the encryption event. Only resolved state may authorize a clear Matrix send.
export async function resolveMatrixRoom(room: IRoom, operation: 'info' | 'readInfo' = 'info'): Promise<Context | undefined> {
	const marker = room.federation?.encryption;
	if (!isPrivateMatrixRoom(room)) {
		if (marker) throw new Error('Matrix encryption requires a private federated room');
		return;
	}
	if (room.encrypted) throw new Error('Native encryption cannot be used in a Matrix room');
	const rid = room._id;
	const session = active;
	const deviceId = await (session?.deviceId ?? getDeviceId());
	const result = await request({ rid, deviceId, op: operation, body: {} }).catch(async (error: unknown) => {
		// A room denial alone cannot tell the user whether this login needs approval.
		if (
			session &&
			session === active &&
			error &&
			typeof error === 'object' &&
			'errorType' in error &&
			error.errorType === 'error-forbidden'
		) {
			if ((await session.account()).status === 'pending') throw new Error('Matrix device pending');
		}
		throw error;
	});
	const { userId, roomId, peers, membership, deviceRevision, audience, encryption } = result;
	if (!roomId || roomId !== room.federation?.mrid || !Array.isArray(peers) || !peers.includes(userId)) {
		throw new Error('Invalid Matrix room');
	}
	if (!marker && encryption === null) return;
	if (encryption?.algorithm !== MEGOLM_ALGORITHM || (marker && marker.algorithm !== MEGOLM_ALGORITHM))
		throw new Error('Unsupported Matrix encryption');
	if (typeof deviceRevision !== 'string' || !REVISION.test(deviceRevision)) throw new Error('Missing Matrix device revision');
	if (typeof audience !== 'string' || !REVISION.test(audience)) throw new Error('Missing Matrix audience');
	if (room.t === 'p') {
		if (typeof membership !== 'string' || !REVISION.test(membership)) throw new Error('Missing Matrix channel membership');
	} else if (membership !== undefined || peers.length > 2) {
		throw new Error('Invalid Matrix DM');
	}
	return { rid, deviceId, userId, roomId, peers, encryption, membership, deviceRevision, audience };
}

const isRenderedMatrixMessage = (message: MatrixMessage) =>
	message.t === 'e2e' && message.e2e === 'done' && message.content?.algorithm === MEGOLM_ALGORITHM;

class Session {
	private readonly login = getLiveLoginToken();

	private id?: Promise<string>;

	get deviceId() {
		this.checkLogin();
		this.id ??= getDeviceId().catch((error) => {
			this.id = undefined;
			throw error;
		});
		return this.id;
	}

	private owner?: MatrixOwner;

	private userId?: string;

	private registeredUser?: string;

	private storageId?: string;

	private closed = false;

	revoked = false;

	private identityReset = false;

	private readonly lifetime = new AbortController();

	constructor(
		private readonly wake: () => void,
		private readonly synced: () => void,
	) {}

	async connect() {
		const id = await this.deviceId;
		this.checkLogin();
		this.owner ??= new MatrixOwner(
			id,
			({ userId }, current) => {
				this.checkLogin();
				this.userId = userId;
				this.storageId = JSON.stringify([userId, id]);
				if (localStorage.getItem(retirementKey(this.storageId))) throw new Error('Matrix session ended');
				setStoredItem(STORAGE_KEYS.MATRIX_DEVICE, this.storageId);
				return MatrixDevice.open(
					userId,
					id,
					async (...call) => {
						this.checkLogin();
						const result = await deviceRequest(id, current, call);
						this.checkLogin();
						return result;
					},
					async () => {
						// A room event or another tab can be the first caller. Only this owner may vouch for a new login.
						if (this.registeredUser === userId) return true;
						const account = await this.account();
						if (account.userId !== userId) throw new Error('Matrix identity changed');
						return account.status !== 'unknown';
					},
				);
			},
			(isOwner) => {
				if (isOwner) this.wake();
				else if (active === this) configureMatrixDiagnostics();
			},
			this.synced,
		);
		return this.owner;
	}

	get leader() {
		return this.owner?.isOwner;
	}

	notifyFollowers() {
		this.owner?.synced();
	}

	private readonly report = async (flags: MatrixDiagnosticReport) => {
		this.checkLogin();
		await sdk.rest.post('/v1/federation.e2ee.diagnostics', flags);
	};

	async account() {
		const deviceId = await this.deviceId;
		const { userId, status, diagnostics, identityReset } = await request({ deviceId, op: 'info', body: {} });
		this.checkLogin();
		configureMatrixDiagnostics(this.leader && diagnostics === true && status === 'active' ? this.report : undefined);
		if (typeof userId !== 'string' || !userId) throw new Error('Invalid Matrix account');
		if (status === 'revoked') {
			this.revoked = true;
			this.userId = userId;
			// A reloaded owner can learn about retirement before it opens the device.
			this.storageId = JSON.stringify([userId, deviceId]);
			this.identityReset = identityReset === true;
			try {
				if (this.identityReset) {
					alertMatrixIdentity('reset');
					localStorage.setItem(`rc-matrix:${this.storageId}:changed:${userId}`, 'reset');
				} else {
					alertMatrixIdentity('revoked');
				}
			} finally {
				this.close();
			}
			throw new MatrixDeviceRevokedError(this.identityReset);
		}
		if (status === 'active' || status === 'pending') this.registeredUser = userId;
		else if (status !== 'unknown' || this.registeredUser) throw new Error('Invalid Matrix device registration');
		return { userId, deviceId, status };
	}

	checkLogin() {
		if (this.revoked) throw new MatrixDeviceRevokedError(this.identityReset);
		if (active !== this || this.closed || this.ended()) throw new Error('Matrix session ended');
	}

	postMedia(endpoint: string, body: string | Uint8Array<ArrayBuffer>, size: number) {
		this.checkLogin();
		if (!isMatrixMediaSizeAllowed(size, matrixMediaLimit())) throw new MatrixMediaError();
		if (!sdk.rest.getCredentials()) throw new Error('Matrix session ended');
		return sdk.rest.send(`/v1/federation.e2ee.media.${endpoint}`, 'POST', {
			body,
			headers: { 'Content-Type': typeof body === 'string' ? 'application/json' : BINARY },
			mode: 'same-origin',
			credentials: 'same-origin',
			redirect: 'error',
			cache: 'no-store',
			signal: this.lifetime.signal,
		});
	}

	// One browser login owns one device. Each operation must keep its own room authorization for the entire exchange.
	async run<T>(context: DeviceContext, operation: (device: MatrixDevice) => Promise<T>): Promise<T> {
		const owner = await this.connect();
		if (context.deviceId !== (await this.deviceId) || (this.userId && context.userId !== this.userId)) {
			throw new Error('Matrix identity changed');
		}
		this.userId = context.userId;
		this.storageId ??= JSON.stringify([context.userId, context.deviceId]);
		const { userId, deviceId, rid, deviceRevision, audience } = context;
		const result = await owner.run({ userId, deviceId, rid, deviceRevision, audience }, operation);
		this.checkLogin();
		return result;
	}

	// A confirmation can exclude other resets, but must never hold the device operation lock.
	async resetIdentity(): Promise<void> {
		const page = new AbortController();
		const cancel = () => page.abort();
		window.addEventListener('pagehide', cancel, { once: true });
		const signal = AbortSignal.any([page.signal, this.lifetime.signal]);
		try {
			const account = await this.account();
			const { deviceId } = account;
			await navigator.locks.request(matrixResetLock(deviceId), { ifAvailable: true }, async (lock) => {
				if (!lock) throw new Error('Matrix identity reset already in progress');
				signal.throwIfAborted();
				const { body, master } = await this.run(account, (device) => device.stageIdentityReset());
				const finish = () => this.run(account, (device) => device.finishIdentityReset(master));
				try {
					signal.throwIfAborted();
					// The native prompt can outlive the HTTP response, including in the back-forward cache.
					const cancelled = new Promise<never>((_, reject) => {
						signal.addEventListener('abort', () => reject(new Error('Matrix identity reset interrupted')), { once: true });
					});
					await Promise.race([sdk.rest.post('/v1/federation.e2ee.reset', { deviceId, body }, { signal }), cancelled]);
				} catch (error) {
					if (signal.aborted || !(await finish())) throw error;
					return;
				}
				if (!(await finish())) throw new Error('Matrix identity reset did not complete');
			});
		} finally {
			window.removeEventListener('pagehide', cancel);
			page.abort();
		}
	}

	// A tab can learn about retirement before it joins the owner channel.
	readonly onRetirement = ({ key, newValue }: StorageEvent) => {
		if (!newValue || !this.storageId || key !== retirementKey(this.storageId)) return;
		this.revoked = true;
		this.storageId = undefined;
		this.close();
	};

	ended() {
		return !this.login || this.login !== getLiveLoginToken();
	}

	replaced() {
		return this.login !== getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	}

	redact(pending?: Set<string>) {
		if (active === this) {
			clearMatrixQuotes();
			clearMatrixOutbox();
		}
		const redactMessage = (message: MatrixMessage): MatrixMessage => {
			pending?.add(message._id);
			return { ...message, msg: '', md: undefined, matrixMedia: undefined, matrixText: undefined, e2e: 'pending' };
		};
		updateMatrixThreadCache((message) => (isRenderedMatrixMessage(message) ? redactMessage(message) : message));
		if (Messages.state.some(isRenderedMatrixMessage)) Messages.state.update(isRenderedMatrixMessage, redactMessage);
	}

	close() {
		if (this.closed) return;
		this.closed = true;
		this.lifetime.abort();
		// An elapsed local deadline locks the view but cannot revoke a login the server may have extended.
		const retire =
			this.revoked ||
			(this.replaced() && !getStoredItem(STORAGE_KEYS.LOGIN_TOKEN) && (!this.storageId || !isMatrixLoginParked(this.storageId)));
		if (this.revoked || this.ended()) this.redact();
		if (retire && this.storageId && (this.revoked || getStoredItem(STORAGE_KEYS.MATRIX_DEVICE) === this.storageId)) {
			retireMatrixLogin(this.storageId);
		}
		void this.owner?.close(retire).catch(() => console.warn('Matrix device cleanup incomplete'));
	}
}

let active: Session | undefined;

export function captureMatrixLogin() {
	const session = active;
	return () => !!session && active === session && !session.revoked && !session.ended();
}

async function withAccount<T>(operation: (device: MatrixDevice) => Promise<T>): Promise<T> {
	const session = active;
	if (!session) throw new Error('Matrix session ended');
	return session.run(await session.account(), operation);
}

export async function readMatrixHistoryAbsences(rid: string, messageIds: string[]): Promise<MatrixHistoryAbsences> {
	const session = active;
	if (!session) throw new Error('Matrix session ended');
	const { uid, roomId, events } = await request({ rid, deviceId: await session.deviceId, op: 'historyAbsences', body: { messageIds } });
	if (session !== active || session.ended() || session.revoked) throw new Error('Matrix session ended');
	if (typeof uid !== 'string' || typeof roomId !== 'string' || !Array.isArray(events) || !events.every((id) => typeof id === 'string')) {
		throw new Error('Invalid Matrix history evidence');
	}
	return { uid, roomId, events };
}

export function readMatrixDeviceStatus(): Promise<MatrixDeviceList> {
	return withAccount((device) => device.devices());
}

export function readMatrixLogoutStatus(): Promise<MatrixDeviceList> {
	return withAccount((device) => device.devices('logout'));
}

export async function inspectMatrixRoom(room: IRoom) {
	const session = active;
	if (!session) throw new Error('Inactive Matrix device');
	const context = await resolveMatrixRoom(room, 'readInfo');
	if (!context) throw new Error('Matrix room is not encrypted');
	return session.run(context, (device) => device.inspectRoom(context.peers));
}

export function listMatrixDevices(): Promise<MatrixDeviceList> {
	return withAccount(async (device) => {
		await device.publish();
		return device.devices();
	});
}

// A failed action can still have changed the remote backup or left a local restore pending.
async function updateAccount<T>(operation: (device: MatrixDevice) => Promise<T>): Promise<T> {
	const current = captureMatrixLogin();
	try {
		return await withAccount(operation);
	} finally {
		if (current()) notifyMatrixRecoveryChanged();
	}
}

export function approveMatrixDevice(deviceId: string, fingerprint: string): Promise<void> {
	return updateAccount((device) => device.approve(deviceId, fingerprint));
}

export function renameMatrixDevice(deviceId: string, displayName: string): Promise<void> {
	return withAccount((device) => device.rename(deviceId, displayName));
}

export function revokeMatrixDevice(deviceId: string): Promise<void> {
	return updateAccount((device) => device.revoke(deviceId));
}

export function setupMatrixRecovery(): Promise<string> {
	return updateAccount((device) => device.setupRecovery());
}

export function checkMatrixRecovery(key: string): Promise<MatrixRecoveryProof | undefined> {
	return withAccount((device) => device.checkRecovery(key));
}

export function confirmMatrixRecovery(proof: MatrixRecoveryProof): Promise<void> {
	return withAccount((device) => device.confirmRecovery(proof));
}

export function recoverMatrixDevice(key: string): Promise<number> {
	return updateAccount((device) => device.recover(key));
}

export function backupMatrixKeys(): Promise<void> {
	return updateAccount((device) => device.backup());
}

export function restoreMatrixKeys(): Promise<number> {
	return updateAccount((device) => device.restore());
}

export async function resetMatrixIdentity(): Promise<void> {
	const session = active;
	if (!session) throw new Error('Matrix session ended');
	const current = captureMatrixLogin();
	try {
		await session.resetIdentity();
	} finally {
		if (current()) notifyMatrixRecoveryChanged();
	}
}

export function rotateMatrixRecovery(expectedVersion?: string): Promise<{ recoveryKey: string; version: string }> {
	return updateAccount((device) => device.rotateRecovery(expectedVersion));
}

export function commitMatrixRotation(version: string): Promise<void> {
	return updateAccount((device) => device.commitRotation(version));
}

export function cancelMatrixRotation(version: string): Promise<void> {
	return updateAccount((device) => device.cancelRotation(version));
}

export async function verifyMatrixIdentity(peer: string, action: VerificationAction, room?: IRoom) {
	if (!room) {
		const state = await withAccount((device) => device.verification(peer, action));
		if (state.phase === 'done' && state.verified) notifyMatrixRecoveryChanged();
		return state;
	}
	const session = active;
	if (!session || room.t !== 'd') throw new Error('Expected Matrix direct room');
	const context = await resolveMatrixRoom(room);
	if (!context || context.userId === peer || context.peers.length !== 2 || !context.peers.includes(peer)) {
		throw new Error('Expected Matrix direct room');
	}
	const { roomId, peers, encryption, audience } = context;
	return session.run(context, (device) => device.verification(peer, action, { roomId, peers, encryption, audience }));
}

async function sendVerificationEvent(context: DeviceContext, encrypted: DeviceOperations['verificationEvent']['body']) {
	const { rid, userId, deviceRevision, audience } = context;
	if (!rid || !deviceRevision || !audience) throw new Error('Missing Matrix verification authorization');
	const _id = crypto.randomUUID();
	const { message } = await sdk.rest.post('/v1/chat.sendMessage', {
		message: { _id, rid, t: 'e2e', e2e: 'pending', content: encryptedContent(encrypted) },
		matrixDeviceRevision: deviceRevision,
		matrixAudience: audience,
	});
	if (message._id !== _id || message.rid !== rid || message.federation?.sender !== userId)
		throw new Error('Unexpected Matrix verification receipt');
	return { event_id: message.federation.eventId };
}

export async function matrixGossip(action?: Parameters<MatrixDevice['gossip']>[0]) {
	const result = await withAccount((device) => device.gossip(action));
	if (result.received) notifyMatrixRecoveryChanged();
	return result;
}

export async function downloadMatrixMedia(rid: string, media: MatrixMediaContent): Promise<Blob> {
	const session = active;
	if (!session) throw new Error('Inactive Matrix device');
	const deviceId = await session.deviceId;
	const blob = await openMatrixMedia(media, async (url, size) => {
		const response = await session.postMedia('download', JSON.stringify({ rid, deviceId, url, size }), size);
		const { headers } = response;
		if (
			response.status !== 200 ||
			headers.get('Content-Type')?.toLowerCase() !== BINARY ||
			headers.get('Content-Length') !== String(size) ||
			headers.has('Content-Encoding')
		) {
			await response.body?.cancel();
			throw new Error('Invalid Matrix media response');
		}
		const bytes = await response.arrayBuffer();
		session.checkLogin();
		return new Uint8Array(bytes);
	});
	session.checkLogin();
	return blob;
}

export type { Context as MatrixRoomContext };

type StagedAttachment = { id: string; file: File; voice: boolean };

async function prepareAttachment(session: Session, context: Context, { file, voice }: StagedAttachment, caption: string) {
	const media = await prepareMatrixMedia(
		file,
		matrixMediaLimit(),
		async (bytes) => {
			const query = new URLSearchParams({ rid: context.rid, deviceId: context.deviceId });
			const response = await session.postMedia(`upload?${query}`, bytes, bytes.byteLength);
			const { success, result }: { success?: unknown; result?: { url?: unknown } } = await response.json();
			session.checkLogin();
			if (success !== true || typeof result?.url !== 'string') throw new Error('Invalid Matrix upload');
			return result.url;
		},
		voice,
	);
	if (caption) media.body = caption;
	return media;
}

function encryptedContent({
	algorithm,
	session_id,
	ciphertext,
	sender_key,
	device_id,
	'm.relates_to': relation,
}: Record<string, unknown> | IEncryptedContentFederation) {
	if (algorithm !== MEGOLM_ALGORITHM || typeof session_id !== 'string' || typeof ciphertext !== 'string') {
		throw new Error('Invalid Megolm ciphertext');
	}
	return {
		algorithm: MEGOLM_ALGORITHM,
		session_id,
		ciphertext,
		...(typeof sender_key === 'string' && { sender_key }),
		...(typeof device_id === 'string' && { device_id }),
		...(typeof relation === 'object' && relation !== null && { 'm.relates_to': relation as Record<string, unknown> }),
	} as const;
}

async function sealMessage(context: Context, _id: string, message: string | MatrixMediaContent, target?: string) {
	if (!active || (!context.membership && context.peers.length !== 2)) throw new Error('Matrix room is not ready');
	const { roomId, peers, encryption, membership, audience } = context;
	const thread = target === undefined ? context.attempt?.thread : undefined;
	const replyTo = target === undefined ? context.attempt?.replyTo : undefined;
	const replyOrEdit = replyTo !== undefined ? { replyTo } : target;
	const destination = thread ? { thread: thread.root, previous: thread.previous, replyTo } : replyOrEdit;
	const content = encryptedContent(
		await active.run(context, (device) =>
			destination === undefined
				? device.encrypt(roomId, peers, message, encryption, membership, audience)
				: device.encrypt(roomId, peers, message, encryption, membership, audience, destination),
		),
	);
	if (target !== undefined && (content['m.relates_to']?.rel_type !== 'm.replace' || content['m.relates_to'].event_id !== target)) {
		throw new Error('Invalid Matrix edit');
	}
	const relation = content['m.relates_to'];
	if (matrixReplyTarget(relation, _id) !== replyTo) throw new Error('Invalid Matrix reply target');
	if (thread) {
		const reply = relation?.['m.in_reply_to'];
		if (
			matrixThreadTarget(relation, _id) !== thread.root ||
			relation?.is_falling_back !== (replyTo === undefined) ||
			!reply ||
			typeof reply !== 'object' ||
			!('event_id' in reply) ||
			reply.event_id !== (replyTo ?? thread.previous)
		)
			throw new Error('Invalid Matrix thread');
	} else if (relation?.rel_type === 'm.thread') throw new Error('Unexpected Matrix thread');
	return {
		message: {
			_id,
			rid: context.rid,
			t: 'e2e',
			e2e: 'pending',
			content,
			...(thread && { tmid: thread.tmid, ...(thread.tshow && { tshow: true }) }),
		},
		matrixDeviceRevision: context.deviceRevision,
		matrixAudience: context.audience,
		...(context.membership && { matrixMembership: context.membership }),
		...(typeof message !== 'string' && { matrixMediaId: message.file.url.slice(message.file.url.lastIndexOf('/') + 1) }),
	} as const;
}

type Unacknowledged = { digest: string; body: OperationParams<'POST', '/v1/chat.sendMessage'> };
const unacknowledged = new WeakMap<object, Unacknowledged>();

type Draft = { attachment?: StagedAttachment; target?: never } | { attachment?: never; target: string };

// A new audience must not turn a lost acknowledgement into a second send.
async function draftDigest({ rid, roomId, userId, deviceId, attempt }: Context, text: string, { attachment, target }: Draft) {
	const thread = attempt?.thread;
	const data = JSON.stringify([
		rid,
		roomId,
		userId,
		deviceId,
		text,
		target,
		attachment?.id,
		attachment?.file.name,
		attachment?.voice,
		thread?.tmid,
		thread?.root,
		thread?.tshow,
		attempt?.replyTo,
	]);
	return Base64.encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data))));
}

async function prepareEnvelope(session: Session, context: Context, id: string, text: string, draft: Draft) {
	const { attempt } = context;
	if (attempt?.refused) return attempt.refused;
	const recovery = attempt?.recovery;
	recovery?.check();
	let content: string | MatrixMediaContent = text;
	if (draft.attachment) {
		const media = attempt?.media ?? prepareAttachment(session, context, draft.attachment, text);
		content = await (recovery ? Promise.race([media, recovery.stopped]) : media);
		if (attempt) attempt.media = content;
		recovery?.check();
	}
	const sealed = sealMessage(context, id, content, draft.target);
	return recovery ? Promise.race([sealed, recovery.stopped]) : sealed;
}

function beforePost(context: Context, body: Unacknowledged['body'], draft: Draft) {
	const { attempt } = context;
	if (attempt?.thread && !attempt.thread.current()) throw new Error('Matrix thread changed');
	if (attempt?.replyCurrent && !attempt.replyCurrent()) throw new Error('Matrix reply target changed');
	if (attempt?.recovery) {
		if (
			body.matrixAudience !== context.audience ||
			body.matrixDeviceRevision !== context.deviceRevision ||
			body.matrixMembership !== context.membership
		)
			throw new Error('Matrix authorization changed');
		// Once posted, only the server response can settle this attempt.
		attempt.recovery.beforePost();
	}
	const { content } = body.message;
	if (draft.target && content?.algorithm === MEGOLM_ALGORITHM) attempt?.onEditPost?.(content.session_id, content.ciphertext);
	attempt?.checkText?.();
}

// A reviewed send keeps the original quote and thread, even after the composer or tab has closed.
const resealText: OutboxSession['reseal'] = async (context, { body: { message }, text }, current) => {
	const { _id, content, tmid, tshow } = message;
	if (!_id || content?.algorithm !== MEGOLM_ALGORITHM) throw new Error('Invalid Matrix outbox entry');
	const relation = content['m.relates_to'];
	const replyTo = matrixReplyTarget(relation, _id);
	const attempt: MatrixSendAttempt = { replyTo };
	if (tmid) {
		const root = matrixThreadTarget(relation, _id);
		const reply = relation?.['m.in_reply_to'];
		if (!root || !reply || typeof reply !== 'object' || !('event_id' in reply) || typeof reply.event_id !== 'string') {
			throw new Error('Invalid Matrix thread');
		}
		attempt.thread = { root, previous: reply.event_id, tmid, tshow: !!tshow, current };
	} else if (relation && !replyTo) throw new Error('Invalid Matrix reply');
	const body = await sealMessage({ ...context, attempt }, crypto.randomUUID(), text);
	return { body, roomId: context.roomId, text, ts: Date.now() };
};

function outboxFor(session: Session, scope: OutboxScope): OutboxSession {
	return {
		scope,
		current: () => active === session && !session.ended() && !session.revoked && getStoredItem(STORAGE_KEYS.USER_ID) === scope.uid,
		receipt: (rid, body) => request({ rid, deviceId: scope.deviceId, op: 'delivery', body }),
		reseal: resealText,
		resolve: async ({ roomId, body }) => {
			const room = body.message.rid && Rooms.state.get(body.message.rid);
			if (!room || room.federation?.encryption?.algorithm !== MEGOLM_ALGORITHM) throw new Error('Matrix room unavailable');
			const fresh = await resolveMatrixRoom(room);
			if (!fresh || fresh.roomId !== roomId || fresh.userId !== scope.userId || fresh.deviceId !== scope.deviceId) {
				throw new Error('Matrix authorization changed');
			}
			return fresh;
		},
	};
}

// Wait for the same login to resume. Never infer ownership from a message or the last room viewed.
async function resumeOutbox(session: Session) {
	const uid = getStoredItem(STORAGE_KEYS.USER_ID);
	const device = getStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	if (!uid || !device) return true;
	const [userId, deviceId] = JSON.parse(device);
	if (deviceId !== (await session.deviceId) || typeof userId !== 'string' || !userId) return true;
	return restoreOutbox(outboxFor(session, { uid, userId, deviceId }), async () => {
		const account = await session.account();
		return account.status === 'active' && account.userId === userId && account.deviceId === deviceId;
	});
}

async function sendMatrixMessage(context: Context, id: string, text: string, composer?: object, draft: Draft = {}) {
	const session = active;
	if (!session || context.deviceId !== (await session.deviceId)) throw new Error('Inactive Matrix device');
	const pending = composer && unacknowledged.get(composer);
	const replay = pending ? pending.digest === (await draftDigest(context, text, draft)) : false;
	if (composer && pending && !replay) unacknowledged.delete(composer);
	const { attempt } = context;
	const body = pending && replay ? pending.body : await prepareEnvelope(session, context, id, text, draft);
	if (active !== session || session.ended() || session.revoked) throw new Error('Inactive Matrix device');
	const delivery = attempt?.delivery;
	if (!delivery) beforePost(context, body, draft);
	try {
		if (delivery) {
			const { roomId, userId, deviceId } = context;
			const outbox = outboxFor(session, { uid: delivery.uid, userId, deviceId });
			return await postOutboxText(outbox, { roomId, ts: delivery.ts, text, body }, delivery, () => beforePost(context, body, draft));
		}
		await sdk.rest.post('/v1/chat.sendMessage', body);
		if (composer) unacknowledged.delete(composer);
	} catch (error) {
		if (!replay && attempt && directoryUnavailable(error)) {
			attempt.refused = body;
			throw new MatrixDirectoryUnavailableError();
		}
		if (composer && !delivery) {
			if (typeof error === 'object' && error && 'errorType' in error && error.errorType === 'error-not-allowed') {
				unacknowledged.delete(composer);
			} else if (!replay) {
				unacknowledged.set(composer, { digest: await draftDigest(context, text, draft), body });
			}
		}
		throw error;
	}
}

export function sendMatrixText(context: Context, id: string, text: string, composer?: object) {
	return sendMatrixMessage(context, id, text, composer);
}

export function sendMatrixAttachment(context: Context, id: string, caption: string, composer: object, attachment: StagedAttachment) {
	return sendMatrixMessage(context, id, caption, composer, { attachment });
}

// A replacement from another device is not an acknowledgement of this edit.
export function matrixEditReceipt(composer: object, mid: string, target: string, sender: string) {
	const pending = unacknowledged.get(composer);
	const content = pending?.body.message.content;
	if (!pending || content?.algorithm !== MEGOLM_ALGORITHM || content['m.relates_to']?.event_id !== target) return;
	const login = captureMatrixLogin();
	return async () => {
		if (!login() || pending !== unacknowledged.get(composer)) return false;
		const { message } = await sdk.rest.get('/v1/chat.getMessage', { msgId: mid });
		const replacement = message.federation?.replacement;
		const relation: Record<string, unknown> | undefined = replacement?.content['m.relates_to'];
		if (
			!login() ||
			pending !== unacknowledged.get(composer) ||
			message._id !== mid ||
			message.rid !== pending.body.message.rid ||
			message.federation?.eventId !== target ||
			message.federation.sender !== sender ||
			!replacement ||
			replacement.sender !== sender ||
			relation?.rel_type !== 'm.replace' ||
			relation.event_id !== target ||
			replacement.content.session_id !== content.session_id ||
			replacement.content.ciphertext !== content.ciphertext
		)
			return false;
		unacknowledged.delete(composer);
		return true;
	};
}

export function sendMatrixEdit(context: Context, id: string, text: string, target: string, composer: object) {
	return sendMatrixMessage(context, id, text, composer, { target });
}

async function decryptMessage(
	device: MatrixDevice,
	roomId: string,
	event: {
		content: NonNullable<MatrixMessage['content']>;
		event_id: string;
		sender: string;
		origin_server_ts: number;
		type: string;
	},
	replacement: NonNullable<MatrixMessage['federation']>['replacement'],
	syncIfMissing: boolean,
) {
	const original = await device.decrypt(roomId, event, syncIfMissing);
	if (typeof original !== 'string') {
		if ('replacement' in original) throw new Error('Unexpected standalone Matrix edit');
		return original;
	}
	if (!replacement) return original;
	const { sender, eventId, originServerTs, content } = replacement;
	if (
		sender !== event.sender ||
		eventId === event.event_id ||
		content['m.relates_to']?.rel_type !== 'm.replace' ||
		content['m.relates_to'].event_id !== event.event_id
	)
		throw new Error('Unexpected Matrix edit target');
	const edit = await device.decrypt(
		roomId,
		{
			type: 'm.room.encrypted',
			sender,
			content,
			event_id: eventId,
			origin_server_ts: originServerTs,
		},
		syncIfMissing,
	);
	if (typeof edit === 'string' || !('replacement' in edit) || edit.replacement !== event.event_id)
		throw new Error('Unexpected Matrix edit');
	return { body: edit.body, editedAt: new Date(originServerTs) };
}

function checkThreadMapping(message: MatrixMessage, relation: Record<string, unknown> | undefined, eventId: string) {
	if (!message.tmid && relation?.rel_type !== 'm.thread') return;
	const rootId = matrixThreadTarget(relation, eventId);
	const parent = message.tmid && Messages.state.get(message.tmid);
	if (
		!message.tmid ||
		message.tmid === message._id ||
		!rootId ||
		(parent && (parent.rid !== message.rid || parent.tmid || parent.federation?.eventId !== rootId))
	) {
		throw new Error('Invalid Matrix thread mapping');
	}
}

export function startMatrix(publish = false) {
	// Only reads may reuse a resolved room. Each send needs current device and membership revisions.
	const contexts = new Map<string, Promise<Context | undefined>>();
	const pending = new Set<string>();

	const contextFor = (room: IRoom) => {
		let result = contexts.get(room._id);
		if (!result) {
			result = resolveMatrixRoom(room, 'readInfo').then(
				(context) => {
					if (!context) contexts.delete(room._id);
					return context;
				},
				(error) => {
					contexts.delete(room._id);
					throw error;
				},
			);
			contexts.set(room._id, result);
		}
		return result;
	};

	const clearPendingRevision = (id: string, revision = 0) => {
		const current = Messages.state.get(id);
		if ((current?.federation?.replacementRevision ?? 0) <= revision) pending.delete(id);
	};

	const receive = async (message: MatrixMessage, syncIfMissing = true, preview = false): Promise<MatrixMessage> => {
		const { _id, rid, federation, content } = message;
		if (
			message.t !== 'e2e' ||
			message.e2e === 'done' ||
			content?.algorithm !== MEGOLM_ALGORITHM ||
			!federation?.eventId ||
			!federation.sender
		) {
			return message;
		}
		try {
			checkThreadMapping(message, content['m.relates_to'], federation.eventId);
			const room = Rooms.state.get(rid);
			const context = room && (await contextFor(room));
			if (context) {
				const event = {
					type: 'm.room.encrypted',
					content,
					event_id: federation.eventId,
					sender: federation.sender,
					origin_server_ts: federation.originServerTs ?? message.ts.getTime(),
				};
				const decrypted = await session.run(context, (device) => {
					const result = decryptMessage(device, context.roomId, event, federation.replacement, syncIfMissing);
					if (syncIfMissing || !session.leader) return result;
					return result.catch((error) => {
						if (active === session) reportMatrixFailure('decryptFailed');
						throw error;
					});
				});
				if (!preview) clearPendingRevision(_id, federation.replacementRevision);
				if (typeof decrypted === 'string') return { ...message, msg: decrypted, matrixText: true, matrixError: undefined, e2e: 'done' };
				if ('editedAt' in decrypted) {
					return {
						...message,
						msg: decrypted.body,
						matrixText: true,
						matrixError: undefined,
						e2e: 'done',
						editedAt: decrypted.editedAt,
						editedBy: { _id: message.u._id, username: message.u.username },
					};
				}
				if ('verification' in decrypted) {
					if (decrypted.verification) wakeMatrix();
					return { ...message, msg: t('Federation_Matrix_Verify_event'), matrixError: undefined, e2e: 'done' };
				}
				const msg = decrypted.filename === decrypted.body ? '' : decrypted.body;
				return { ...message, msg, matrixMedia: decrypted, matrixError: undefined, e2e: 'done' };
			}
		} catch (error) {
			const matrixError = error instanceof MissingRoomKeyError ? error.reason : matrixFailure(error);
			if (preview && !(error instanceof MissingRoomKeyError) && matrixError !== 'recovery') throw error;
			if (matrixError !== message.matrixError) message = { ...message, matrixError };
		}
		if (preview) return message;
		pending.add(_id);
		if (syncIfMissing && active === session) stream.wake();
		return message;
	};

	const applyDecryption = (current: MatrixMessage, result?: MatrixMessage): MatrixMessage => {
		if (
			!result ||
			current.e2e !== 'pending' ||
			current.rid !== result.rid ||
			current.tmid !== result.tmid ||
			current.federation?.eventId !== result.federation?.eventId ||
			current.federation?.replacementRevision !== result.federation?.replacementRevision
		)
			return current;
		if (result.e2e !== 'done')
			return result.matrixError === current.matrixError ? current : { ...current, matrixError: result.matrixError };
		return {
			...current,
			msg: result.msg,
			matrixMedia: result.matrixMedia,
			matrixText: result.matrixText,
			editedAt: result.editedAt,
			editedBy: result.editedBy,
			matrixError: undefined,
			e2e: 'done',
		};
	};

	const retryPending = async () => {
		quotes.retry();
		if (!pending.size) return;
		const threads = new Map<string, MatrixMessage>();
		updateMatrixThreadCache((message) => {
			if (message.e2e === 'pending' && pending.has(message._id)) threads.set(message._id, message);
			return message;
		});
		for (const id of pending) {
			if (active !== session || session.revoked) return;
			const message = threads.get(id) ?? Messages.state.get(id);
			if (message?.e2e !== 'pending') {
				pending.delete(id);
				continue;
			}
			const decrypted = await receive(message, false);
			if (active !== session || session.revoked || session.ended()) return;
			if (threads.has(id)) threads.set(id, decrypted);
			const current = Messages.state.get(id);
			if (!current) continue;
			const updated = applyDecryption(current, decrypted);
			if (updated !== current) Messages.state.store(updated);
		}
		if (threads.size) updateMatrixThreadCache((message) => applyDecryption(message, threads.get(message._id)));
	};

	const stream = new MatrixStream(async () => {
		if (session.revoked || active !== session || !session.leader || (!publish && !pending.size && !quotes.pending)) return 'stop';
		let account = await session.account();
		if (account.status === 'unknown' && publish) {
			await session.run(account, (device) => device.publish());
			account = await session.account();
		}
		if (account.status === 'active') {
			await session.run(account, (device) => device.sync());
			session.notifyFollowers();
			await retryPending();
		} else if (account.status === 'pending') {
			for (const id of pending) {
				const message: MatrixMessage | undefined = Messages.state.get(id);
				if (message?.e2e !== 'pending' || message.matrixError === 'recovery') continue;
				const updated: MatrixMessage = { ...message, matrixError: 'recovery' };
				Messages.state.store(updated);
			}
			if (publish) await session.run(account, (device) => device.publish());
		}
		return 'idle';
	});
	const session = new Session(stream.reconnect, () => void retryPending());
	configureMatrixDiagnostics();
	active = session;
	const quotes = startMatrixQuoteCache(
		async (rid, eventId) => {
			const { message } = await request({ rid, deviceId: await session.deviceId, op: 'quote', body: { eventId } });
			if (
				active !== session ||
				session.ended() ||
				session.revoked ||
				!message ||
				message.rid !== rid ||
				message.federation?.eventId !== eventId ||
				!message.federation.sender ||
				message.t !== 'e2e' ||
				message.e2e !== 'pending' ||
				message.content?.algorithm !== MEGOLM_ALGORITHM ||
				message._hidden ||
				message.temp ||
				!message.u?._id
			)
				return null;
			return { ...message, ts: new Date(message.ts), _updatedAt: new Date(message._updatedAt), msg: '' };
		},
		(message) => receive(message, false, true),
		stream.wake,
	);

	let restoreNeeded = publish;
	const restore = () => {
		if (!restoreNeeded) return;
		restoreNeeded = false;
		void resumeOutbox(session).then(
			(complete) => {
				restoreNeeded = !complete;
			},
			() => {
				restoreNeeded = true;
			},
		);
	};
	restore();
	const reconnect = () => {
		restore();
		contexts.clear();
		if (session.leader) stream.reconnect();
		else if (publish || pending.size || quotes.pending) void session.connect().catch(() => undefined);
	};
	const visible = () => {
		if (!document.hidden) reconnect();
	};
	window.addEventListener('online', reconnect);
	window.addEventListener('storage', session.onRetirement);
	document.addEventListener('visibilitychange', visible);
	const offWake = onMatrixWake(
		() => {
			if (session.leader) stream.wake();
		},
		() => {
			reconnect();
			// Missed edits and deletions outside the loaded history range are not part of chat.syncMessages.
			refreshMatrixQuotes();
		},
	);
	const offReceive = onClientMessageReceived.use(receive);
	for (const message of Messages.state.records.values()) {
		if (message.e2e === 'pending' && message.content?.algorithm === MEGOLM_ALGORITHM) pending.add(message._id);
	}
	if (publish || pending.size) {
		void session.connect().catch(() => {
			if (active === session) console.warn('Matrix device unavailable');
		});
	}
	const stop = () => {
		if (active === session) {
			active = undefined;
			clearMatrixOutbox();
			configureMatrixDiagnostics();
		}
		window.removeEventListener('online', reconnect);
		window.removeEventListener('storage', session.onRetirement);
		document.removeEventListener('visibilitychange', visible);
		offWake();
		offLogin();
		offReceive();
		quotes.close();
		stream.close();
		session.close();
	};
	const offLogin = subscribeStoredItem(() => {
		if (!session.ended()) return;
		if (session.replaced()) stop();
		else session.redact(pending);
	});
	return stop;
}
