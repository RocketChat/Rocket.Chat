import type { OperationParams } from '@rocket.chat/rest-typings';

import { MEGOLM_ALGORITHM } from '../../../../lib/isMatrixEncryptedMessage';
import { validMatrixEventId } from './MatrixThread';

export type OutboxScope = { uid: string; userId: string; deviceId: string };
export type OutboxRecord = { roomId: string; ts: number; text: string; body: OperationParams<'POST', '/v1/chat.sendMessage'> };

type Envelope = Omit<OutboxRecord, 'text'>;
type Stored = Envelope & OutboxScope & { iv: Uint8Array<ArrayBuffer>; preview: ArrayBuffer };

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const identifier = (value: unknown): value is string => typeof value === 'string' && /^\S+$/.test(value);
const revision = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const publicKey = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9+/]{43}$/.test(value);

function only(value: unknown, fields: string[]): value is Record<string, unknown> {
	return (
		!!value &&
		typeof value === 'object' &&
		Object.getPrototypeOf(value) === Object.prototype &&
		Object.keys(value).every((field) => fields.includes(field))
	);
}

// Only the wire representation of a sealed text send belongs here, never a composer or a rendered message.
function sealed(body: unknown, deviceId: string): body is OutboxRecord['body'] & { message: { _id: string } } {
	if (
		!only(body, ['message', 'matrixDeviceRevision', 'matrixAudience', 'matrixMembership']) ||
		!revision(body.matrixDeviceRevision) ||
		!revision(body.matrixAudience) ||
		('matrixMembership' in body && !revision(body.matrixMembership))
	)
		return false;
	const { message } = body;
	if (
		!only(message, ['_id', 'rid', 't', 'e2e', 'content', 'tmid', 'tshow']) ||
		!identifier(message._id) ||
		!identifier(message.rid) ||
		message.t !== 'e2e' ||
		message.e2e !== 'pending'
	)
		return false;
	const { content } = message;
	if (
		!only(content, ['algorithm', 'session_id', 'ciphertext', 'sender_key', 'device_id', 'm.relates_to']) ||
		content.algorithm !== MEGOLM_ALGORITHM ||
		!publicKey(content.session_id) ||
		typeof content.ciphertext !== 'string' ||
		content.ciphertext.length % 4 === 1 ||
		!/^Aw[g-j][A-Za-z0-9+/]{121,}$/.test(content.ciphertext) ||
		('sender_key' in content && !publicKey(content.sender_key)) ||
		('device_id' in content && content.device_id !== deviceId)
	)
		return false;
	return validRelation(message, content);
}

function validRelation(message: Record<string, unknown>, content: Record<string, unknown>) {
	const threaded = 'tmid' in message;
	if ('tshow' in message && (!threaded || message.tshow !== true)) return false;
	if (!('m.relates_to' in content)) return !threaded;
	const relation = content['m.relates_to'];
	if (!only(relation, threaded ? ['rel_type', 'event_id', 'is_falling_back', 'm.in_reply_to'] : ['m.in_reply_to'])) return false;
	const reply = relation['m.in_reply_to'];
	if (!only(reply, ['event_id']) || !validMatrixEventId(reply.event_id)) return false;
	return (
		!threaded ||
		(identifier(message.tmid) &&
			message.tmid !== message._id &&
			relation.rel_type === 'm.thread' &&
			validMatrixEventId(relation.event_id) &&
			typeof relation.is_falling_back === 'boolean')
	);
}

function identity({ userId, deviceId, uid }: OutboxScope) {
	if (!identifier(userId) || !identifier(deviceId) || !identifier(uid)) throw new Error('Invalid Matrix outbox identity');
	return [userId, deviceId, uid];
}

// All components of a journal key are strings. An array sorts after every possible suffix at this position.
const prefix = (parts: string[]) => IDBKeyRange.bound(parts, [...parts, []]);

function request<T>(operation: IDBRequest<T>): Promise<T> {
	const { promise, resolve, reject } = Promise.withResolvers<T>();
	operation.onsuccess = () => resolve(operation.result);
	operation.onerror = () => reject(operation.error);
	return promise;
}

async function transaction<T>(
	mode: 'readonly' | 'readwrite',
	run: (keys: IDBObjectStore, pending: IDBObjectStore) => Promise<T>,
): Promise<T> {
	const open = indexedDB.open('rc-matrix-outbox', 1);
	open.onupgradeneeded = () => {
		open.result.createObjectStore('keys');
		open.result.createObjectStore('pending', { keyPath: ['userId', 'deviceId', 'uid', 'body.message._id'] });
	};
	const db = await request(open);
	const tx = db.transaction(['keys', 'pending'], mode, { durability: 'strict' });
	db.close();
	const committed = Promise.withResolvers<void>();
	tx.oncomplete = () => committed.resolve();
	tx.onabort = () => committed.reject(new Error('Cannot update Matrix outbox', { cause: tx.error }));
	const [result] = await Promise.all([run(tx.objectStore('keys'), tx.objectStore('pending')), committed.promise]);
	return result;
}

function validKey(key: unknown): key is CryptoKey {
	return (
		key instanceof CryptoKey &&
		!key.extractable &&
		key.algorithm.name === 'AES-GCM' &&
		key.usages.includes('encrypt') &&
		key.usages.includes('decrypt')
	);
}

async function requireActive(keys: IDBObjectStore, [userId, deviceId]: string[]) {
	if (await request(keys.get([userId, deviceId]))) throw new Error('Retired Matrix outbox');
}

async function previewKey(owner: string[]) {
	const existing = await transaction('readonly', (keys) => request<unknown>(keys.get(owner)));
	if (existing !== undefined) return existing;
	const candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
	return transaction('readwrite', async (keys) => {
		await requireActive(keys, owner);
		const winner = await request<unknown>(keys.get(owner));
		if (winner !== undefined) return winner;
		keys.add(candidate, owner);
		return candidate;
	});
}

const aad = (owner: string[], { roomId, ts, body }: Envelope) => encoder.encode(JSON.stringify([owner, roomId, ts, body]));

async function restore(owner: string[], key: CryptoKey, row: Stored): Promise<OutboxRecord | undefined> {
	const { roomId, ts, body, iv, preview } = row;
	if (
		!identifier(roomId) ||
		!roomId.startsWith('!') ||
		!Number.isSafeInteger(ts) ||
		!sealed(body, owner[1]) ||
		!(iv instanceof Uint8Array) ||
		iv.length !== 12 ||
		!(preview instanceof ArrayBuffer)
	)
		return;
	try {
		const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad(owner, row) }, key, preview);
		return { roomId, ts, body, text: decoder.decode(bytes) };
	} catch (error) {
		// A damaged row or a lost key must not hide other authenticated drafts.
		if (!(error instanceof DOMException && error.name === 'OperationError')) throw error;
	}
}

export async function saveOutbox(scope: OutboxScope, { roomId, ts, text, body: original }: OutboxRecord, replaces?: string): Promise<void> {
	const owner = identity(scope);
	const [userId, deviceId, uid] = owner;
	const body = structuredClone(original);
	if (!identifier(roomId) || !roomId.startsWith('!') || !Number.isSafeInteger(ts) || typeof text !== 'string' || !sealed(body, deviceId)) {
		throw new Error('Invalid Matrix outbox message');
	}
	const key = await previewKey(owner);
	if (!validKey(key)) throw new Error('Invalid Matrix outbox key');
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const additionalData = aad(owner, { roomId, ts, body });
	const preview = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData }, key, encoder.encode(text));
	const previous: Stored | undefined = await transaction('readwrite', async (keys, pending) => {
		await requireActive(keys, owner);
		const prior = await request<Stored | undefined>(pending.get([...owner, body.message._id]));
		// A crash or quota error must leave exactly one recoverable submission.
		if (replaces !== undefined) {
			const old = [...owner, replaces];
			if (prior || !(await request(pending.getKey(old)))) throw new Error('Matrix outbox message conflict');
			pending.delete(old);
		}
		if (!prior) pending.add({ userId, deviceId, uid, roomId, ts, body, iv, preview } satisfies Stored);
		return prior;
	});
	if (
		previous &&
		(previous.roomId !== roomId ||
			JSON.stringify(previous.body) !== JSON.stringify(body) ||
			(await restore(owner, key, previous))?.text !== text)
	)
		throw new Error('Matrix outbox message conflict');
}

export async function readOutbox(scope: OutboxScope): Promise<OutboxRecord[]> {
	const owner = identity(scope);
	const [key, rows] = await transaction('readonly', (keys, pending) =>
		Promise.all([request(keys.get(owner)), request(pending.getAll(prefix(owner)))]),
	);
	if (!validKey(key)) return [];
	const records = await Promise.all(rows.map((row) => restore(owner, key, row)));
	return records.filter((row) => row !== undefined).sort((a, b) => a.ts - b.ts);
}

export async function hasOutbox(scope: OutboxScope, id: string): Promise<boolean> {
	const key = [...identity(scope), id];
	return transaction('readonly', async (_keys, pending) => (await request(pending.getKey(key))) !== undefined);
}

export async function deleteOutbox(scope: OutboxScope, id: string): Promise<void> {
	const key = [...identity(scope), id];
	await transaction('readwrite', (_keys, pending) => request(pending.delete(key)));
}

// A WebCrypto operation in another tab can finish after logout. Fence both key creation and the final insert.
export async function retireOutbox(userId: string, deviceId: string): Promise<void> {
	const device = [userId, deviceId];
	await transaction('readwrite', async (keys, pending) => {
		const range = prefix(device);
		pending.delete(range);
		keys.delete(range);
		keys.put(true, device);
	});
}
