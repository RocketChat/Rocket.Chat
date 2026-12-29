import type { MatrixRoomOperations } from '@rocket.chat/rest-typings';

import { MEGOLM_ALGORITHM } from '../../../../lib/isMatrixEncryptedMessage';
import { enqueueMatrixText, hasMatrixPending, type MatrixDelivery, type MatrixSealed } from '../../chats/matrixOutbox';
import { sdk } from '../../SDKClient';
import type { MatrixRoomContext } from './MatrixClient';
import { MatrixSealedAudienceChangedError, matrixSendLabel } from './MatrixFailures';
import { deleteOutbox, hasOutbox, readOutbox, saveOutbox, type OutboxRecord, type OutboxScope } from './MatrixOutboxJournal';

export class MatrixOutboxStorageError extends Error {}

export type OutboxSession = {
	scope: OutboxScope;
	current: () => boolean;
	receipt: (rid: string, body: MatrixRoomOperations['delivery']['body']) => Promise<MatrixRoomOperations['delivery']['result']>;
	resolve: (record: OutboxRecord) => Promise<MatrixRoomContext>;
	reseal: (context: MatrixRoomContext, record: OutboxRecord, current: () => boolean) => Promise<OutboxRecord>;
};

// The lock covers the receipt check and the write. A second tab must observe the first tab's acknowledgement or dismissal.
function transaction<T>(scope: OutboxScope, id: string, operation: () => Promise<T>) {
	return navigator.locks.request(`rc-matrix:outbox:${scope.deviceId}:${id}`, operation);
}

function envelope({ body: { message } }: OutboxRecord) {
	const { _id: id, rid, content } = message;
	if (!id || !rid || content?.algorithm !== MEGOLM_ALGORITHM) throw new Error('Invalid Matrix outbox entry');
	return { id, rid, sessionId: content.session_id, ciphertext: content.ciphertext };
}

async function checkReceipt(session: OutboxSession, record: OutboxRecord) {
	const { id, rid, sessionId, ciphertext } = envelope(record);
	const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ciphertext));
	const ciphertextHash = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
	if (!session.current()) throw new Error('Inactive Matrix device');
	const result = await session.receipt(rid, { messageId: id, sessionId, ciphertextHash });
	if (!session.current()) throw new Error('Inactive Matrix device');
	if (result.status === 'accepted') await deleteOutbox(session.scope, id);
	return result.status;
}

async function authorize(session: OutboxSession, record: OutboxRecord, reviewed?: MatrixRoomContext) {
	const fresh = await session.resolve(record);
	const { body } = record;
	const changed = reviewed
		? fresh.audience !== reviewed.audience ||
			fresh.deviceRevision !== reviewed.deviceRevision ||
			fresh.membership !== reviewed.membership ||
			fresh.peers.length !== reviewed.peers.length ||
			fresh.peers.some((peer, i) => peer !== reviewed.peers[i])
		: fresh.audience !== body.matrixAudience ||
			fresh.deviceRevision !== body.matrixDeviceRevision ||
			fresh.membership !== body.matrixMembership;
	if (changed) throw new MatrixSealedAudienceChangedError();
	return fresh;
}

async function post(session: OutboxSession, record: OutboxRecord) {
	const { id } = envelope(record);
	try {
		await sdk.rest.post('/v1/chat.sendMessage', record.body);
	} catch (error) {
		// A refused post stays sealed. A failed diagnostic lookup must not trigger directory recovery or a resend.
		if (
			error &&
			typeof error === 'object' &&
			'errorType' in error &&
			(error.errorType === 'error-forbidden' || error.errorType === 'error-not-allowed') &&
			session.current()
		) {
			await authorize(session, record).catch((cause: unknown) => {
				if (cause instanceof MatrixSealedAudienceChangedError) throw cause;
				throw error;
			});
		}
		throw error;
	}
	// Once acknowledged, a cleanup failure must not present a second send to the user.
	await deleteOutbox(session.scope, id).catch(() => console.warn('Matrix outbox cleanup incomplete'));
}

function sealed(session: OutboxSession, record: OutboxRecord): MatrixSealed {
	const { id, sessionId, ciphertext } = envelope(record);
	const { scope } = session;
	const absent = async (current: () => boolean) => {
		if (!current() || !session.current() || !(await hasOutbox(scope, id))) return false;
		const status = await checkReceipt(session, record);
		if (status === 'accepted') return false;
		if (status !== 'absent') throw new Error('Unconfirmed Matrix delivery');
		return current();
	};
	return {
		id,
		ts: record.ts,
		sessionId,
		ciphertext,
		forget: () => transaction(scope, id, () => deleteOutbox(scope, id)),
		retry: (current) =>
			transaction(scope, id, async () => {
				if (!(await absent(current))) return 'settled';
				await authorize(session, record);
				if (!current() || !session.current()) throw new Error('Inactive Matrix device');
				await post(session, record);
				return 'posted';
			}),
		review: (current) =>
			transaction(scope, id, async () => {
				if (!(await absent(current))) return;
				const reviewed = await session.resolve(record);
				if (!current() || !session.current()) throw new Error('Inactive Matrix device');
				return {
					peers: reviewed.peers,
					send: (delivery: MatrixDelivery) =>
						transaction(scope, id, async () => {
							if (!(await absent(current))) return 'settled' as const;
							const fresh = await authorize(session, record, reviewed);
							if (!current() || !session.current()) throw new Error('Inactive Matrix device');
							const next = await session.reseal(fresh, record, current);
							await commit(session, next, delivery, { replaces: id });
							return 'posted' as const;
						}),
				};
			}),
	};
}

export async function postOutboxText(session: OutboxSession, record: OutboxRecord, delivery: MatrixDelivery, beforePost: () => void) {
	await commit(session, record, delivery, { beforePost });
}

async function commit(
	session: OutboxSession,
	record: OutboxRecord,
	delivery: MatrixDelivery,
	options: { beforePost: () => void } | { replaces: string },
) {
	const { id } = envelope(record);
	const { scope } = session;
	await transaction(scope, id, async () => {
		if (!delivery.current() || !session.current()) throw new Error('Inactive Matrix device');
		try {
			if ('replaces' in options) await saveOutbox(scope, record, options.replaces);
			else await saveOutbox(scope, record);
		} catch (error) {
			throw new MatrixOutboxStorageError('Matrix outbox storage unavailable', { cause: error });
		}
		delivery.posting(sealed(session, record));
		if (!delivery.current() || !session.current()) throw new Error('Inactive Matrix device');
		if ('beforePost' in options) options.beforePost();
		await post(session, record);
	});
}

// A reload is not consent to send. Only an explicit retry can replay the original encrypted transaction.
export async function restoreOutbox(session: OutboxSession, verifyAccount: () => Promise<boolean>) {
	const { scope } = session;
	const records = await readOutbox(scope);
	if (!records.length) return true;
	if (!session.current() || !(await verifyAccount())) return false;
	let incomplete = false;
	for (const record of records) {
		if (!session.current()) return;
		const { id, rid } = envelope(record);
		if (hasMatrixPending(id)) continue;
		try {
			await transaction(scope, id, async () => {
				if (hasMatrixPending(id) || !(await hasOutbox(scope, id))) return;
				const status = await checkReceipt(session, record);
				if (status === 'accepted' || !session.current()) return;
				if (status !== 'absent' && status !== 'conflict') throw new Error('Unconfirmed Matrix delivery');
				const { tmid, tshow } = record.body.message;
				enqueueMatrixText(
					{ id, rid, tmid, tshow, uid: scope.uid, text: record.text },
					{ sealed: sealed(session, record), ts: record.ts },
					matrixSendLabel,
				);
			});
		} catch {
			incomplete = true;
		}
	}
	return !incomplete;
}
