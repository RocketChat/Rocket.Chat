import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

import { ClientSafeError } from '@rocket.chat/core-services';
import type { IEncryptedContentFederation, IMessage, IRoom } from '@rocket.chat/core-typings';
import type { IMatrixLocalSend } from '@rocket.chat/model-typings';
import { getMongoClient, MatrixLocalSends, Messages, Uploads } from '@rocket.chat/models';
import { makeFunction } from '@rocket.chat/patch-injection';

import { settings } from '../../settings';
import { isCurrentMatrixAudience, requireLocalMatrixQuote } from './matrixEnvelope';
import type { SendMessageOptions } from './sendMessage';

export const matrixRetryInterval = 60_000;

type Proof = Pick<IMatrixLocalSend, 'roomId' | 'sender' | 'deviceId' | 'revision' | 'audience' | 'membership'>;
export type MatrixAdmission = { admissionId: string; proof: Proof };
export type MatrixEditAdmission = IMatrixLocalSend & { edit: NonNullable<IMatrixLocalSend['edit']> };

export const commitMatrixEdit = makeFunction(
	async (_pending: MatrixEditAdmission, _original: IMessage, _room: IRoom): Promise<IMessage> => {
		throw new ClientSafeError('error-not-allowed', 'Matrix editing is unavailable');
	},
);

/** A retry belongs to exactly one encrypted message, not just its client-selected ID. */
export function matrixMessageDigest(message: Pick<IMessage, 'rid' | 'u' | 'ts' | 'content' | 'tmid' | 'tshow'>) {
	const binding = [message.rid, message.u._id, message.u.username, message.ts, message.content];
	if (message.tmid) binding.push(message.tmid, message.tshow ? 'broadcast' : 'thread');
	return createHash('sha256').update(JSON.stringify(binding)).digest('hex');
}

/** Bind the original and the encrypted revision, not the server's receipt time on each retry. */
export function matrixEditDigest(original: IMessage, content: IEncryptedContentFederation) {
	return createHash('sha256')
		.update(
			JSON.stringify([
				original._id,
				matrixMessageDigest(original),
				content['m.relates_to']?.event_id,
				content.algorithm,
				content.session_id,
				content.ciphertext,
				content.sender_key,
				content.device_id,
			]),
		)
		.digest('hex');
}

function sameProof(pending: IMatrixLocalSend, proof: Proof) {
	return (
		pending.roomId === proof.roomId &&
		pending.sender === proof.sender &&
		pending.deviceId === proof.deviceId &&
		pending.revision === proof.revision &&
		pending.membership === proof.membership &&
		pending.audience === proof.audience
	);
}

export async function queueMatrixEdit(pending: MatrixEditAdmission) {
	try {
		await MatrixLocalSends.insertOne(pending, { writeConcern: { w: 'majority' } });
	} catch (error) {
		if (!(error instanceof Error && 'code' in error && error.code === 11000)) throw error;
		const work = await MatrixLocalSends.findOneById(pending._id, { readPreference: 'primary' });
		if (work && (work.admissionId !== pending.admissionId || work.digest !== pending.digest || !sameProof(work, pending))) {
			throw new ClientSafeError('error-not-allowed', 'Matrix edit ID cannot be reused');
		}
	}
}

const sendDenied = 'Matrix message was not sent. Check room and device access, then try again.';

function requireSameMessage(saved: IMessage | null, draft: IMessage) {
	if (!saved) throw new ClientSafeError('error-not-allowed', sendDenied);
	if (
		saved.u._id !== draft.u._id ||
		saved.u.username !== draft.u.username ||
		saved.rid !== draft.rid ||
		saved.tmid !== draft.tmid ||
		saved.tshow !== draft.tshow ||
		saved._hidden ||
		'editedAt' in saved ||
		saved.msg !== '' ||
		saved.t !== 'e2e' ||
		!isDeepStrictEqual(saved.content, draft.content)
	) {
		throw new ClientSafeError('error-not-allowed', 'Matrix message ID cannot be reused. Start a new message.');
	}
	return saved;
}

/** Only an exact replay can acknowledge durable work without authorizing another send. */
export async function acknowledgeMatrixMessage(draft: IMessage, proof: Proof, mediaId?: string, existing?: IMessage) {
	const pending = await MatrixLocalSends.findOneById(draft._id, { readPreference: 'primary' });
	// Projection can finish between the duplicate check and reading the private record.
	const saved = requireSameMessage(
		existing && pending ? existing : await Messages.findOneById(draft._id, { readPreference: 'primary' }),
		draft,
	);
	const bound = await Uploads.findMatrixMediaByMessageIds([saved._id]).next();
	if (bound?.federation?.mediaId !== mediaId) {
		throw new ClientSafeError('error-not-allowed', 'Matrix message attachment changed');
	}
	if (saved.federation) {
		if (saved.federation.version === 1 && saved.federation.sender === proof.sender && saved.federation.eventId) return saved;
	} else if (pending && pending.digest === matrixMessageDigest(saved) && sameProof(pending, proof)) {
		return saved;
	}
	throw new ClientSafeError('error-not-allowed', sendDenied);
}

function requireLocalSender(message: IMessage, room: IRoom, user: IMessage['u']) {
	if (message.u._id !== user._id || message.u.username !== user.username || message.rid !== room._id) {
		throw new ClientSafeError('error-not-allowed', 'Matrix message sender or room changed');
	}
}

export async function insertMatrixMessage(message: IMessage, room: IRoom, user: IMessage['u'], options: SendMessageOptions) {
	const { matrixDevice, matrixAudience, matrixMembership, matrixMediaId } = options;
	requireLocalSender(message, room, user);
	if (!room.federation?.mrid || !matrixDevice || !matrixAudience || options.upsert) {
		throw new ClientSafeError('error-not-allowed', 'Missing Matrix message authorization');
	}
	const serverName = settings.get<string>('Federation_Service_Domain');
	const proof: Proof = {
		roomId: room.federation.mrid,
		sender: `@${user.username}:${serverName}`,
		deviceId: matrixDevice.id,
		revision: matrixDevice.revision,
		audience: matrixAudience,
		...(matrixMembership && { membership: matrixMembership }),
	};
	const { content } = message;
	if (content?.algorithm === 'm.megolm.v1.aes-sha2' && content['m.relates_to']?.rel_type === 'm.replace') {
		const target = content['m.relates_to'].event_id;
		if (
			!message._id ||
			typeof target !== 'string' ||
			matrixMediaId !== undefined ||
			(await Messages.findOneById(message._id, { projection: { _id: 1 }, readPreference: 'primary' }))
		) {
			throw new ClientSafeError('error-not-allowed', 'Expected a new encrypted text edit');
		}
		const original = await Messages.findOneByFederationId(target);
		if (!original || original.rid !== room._id || original.u._id !== user._id || original.u.username !== user.username) {
			throw new ClientSafeError('error-not-allowed', 'Matrix message is unavailable for editing');
		}
		const admissionId = createHash('sha256')
			.update(JSON.stringify(['m.replace', proof.roomId, proof.sender, user._id, message._id]))
			.digest('hex');
		const pending = {
			_id: message._id,
			admissionId,
			digest: matrixEditDigest(original, content),
			...proof,
			edit: { originalId: original._id, content },
			nextAttempt: new Date(Date.now() + matrixRetryInterval),
		};
		return { edited: await commitMatrixEdit(pending, original, room) };
	}
	if (message._id) {
		const saved = await Messages.findOneById(message._id, { readPreference: 'primary' });
		if (saved) return { replay: await acknowledgeMatrixMessage(message, proof, matrixMediaId, saved) };
	}
	if (!message.tmid && content?.algorithm === 'm.megolm.v1.aes-sha2' && content['m.relates_to']) {
		await requireLocalMatrixQuote(content['m.relates_to'], room._id);
	}
	if (!(await isCurrentMatrixAudience(room, user.username, matrixDevice, matrixAudience, matrixMembership))) {
		throw new ClientSafeError('error-not-allowed', 'Matrix device access, room membership or encryption settings changed. Try again.');
	}
	const admissionId = randomUUID();
	const digest = matrixMessageDigest(message);
	try {
		message._id = await getMongoClient().withSession((session) =>
			session.withTransaction(
				async () => {
					const { insertedId } = await Messages.insertOne(message, { session });
					let media: IMatrixLocalSend['media'];
					if (matrixMediaId) {
						const claim = await Uploads.claimMatrixMedia(
							matrixMediaId,
							serverName,
							message.rid,
							proof.roomId,
							user._id,
							insertedId,
							session,
						);
						if (!claim?.expiresAt) throw new ClientSafeError('error-not-allowed', 'Matrix attachment unavailable');
						media = { _id: claim._id, expiresAt: claim.expiresAt };
					}
					await MatrixLocalSends.insertOne(
						{
							_id: insertedId,
							admissionId,
							digest,
							...proof,
							...(media && { media }),
							nextAttempt: new Date(Date.now() + matrixRetryInterval),
						},
						{ session },
					);
					return insertedId;
				},
				{ writeConcern: { w: 'majority' } },
			),
		);
	} catch (error) {
		if (message._id && error instanceof Error && 'code' in error && error.code === 11000) {
			return { replay: await acknowledgeMatrixMessage(message, proof, matrixMediaId) };
		}
		throw error;
	}
	return { admissionId, proof };
}
