import type { IEncryptedContentFederation, IMessage, IRoomNativeFederated } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-matrix';
import { eventIdSchema } from '@rocket.chat/federation-sdk';
import { Messages } from '@rocket.chat/models';
import { ajv, type MatrixRoomOperations } from '@rocket.chat/rest-typings';

import { isMatrixOriginalRelation } from '../../../server/lib/messages/matrixEnvelope';
import { resolveMatrixDeviceRoom } from './matrixDeviceRoom';

const eventIdPattern = /^\$[A-Za-z0-9_.:+/-]{1,254}$/;
export const isMatrixQuoteRequest = ajv.compile<MatrixRoomOperations['quote']['body']>({
	type: 'object',
	properties: { eventId: { type: 'string', pattern: eventIdPattern.source } },
	required: ['eventId'],
	additionalProperties: false,
});

/** A current subscription does not grant access to events from before a join or during an absence. */
async function visibleEnvelope(
	room: IRoomNativeFederated,
	userId: string,
	eventId: string,
	sender: string,
	content: IEncryptedContentFederation,
): Promise<IEncryptedContentFederation | undefined> {
	const { algorithm, ciphertext, session_id, sender_key, device_id, 'm.relates_to': relation } = content;
	if (
		algorithm !== 'm.megolm.v1.aes-sha2' ||
		typeof ciphertext !== 'string' ||
		!ciphertext ||
		typeof session_id !== 'string' ||
		!session_id
	)
		return;

	const id = eventIdSchema.parse(eventId);
	const record = await federationSDK.getEventById(id, 'm.room.encrypted');
	if (!record?.stateId || record.outlier || record.partial || record.rejectCode) return;
	const { event } = record;
	if (
		event.type !== 'm.room.encrypted' ||
		'state_key' in event ||
		event.unsigned?.redacted_because !== undefined ||
		(record.roomId ?? event.room_id) !== room.federation.mrid ||
		event.sender !== sender ||
		event.content.algorithm !== algorithm ||
		event.content.ciphertext !== ciphertext ||
		event.content.session_id !== session_id
	)
		return;
	const state = await federationSDK.findStateAtEvent(id);
	if (!resolveMatrixDeviceRoom(userId, room, state, 'quote')) return;

	return {
		algorithm,
		ciphertext,
		session_id,
		...(typeof sender_key === 'string' && { sender_key }),
		...(typeof device_id === 'string' && { device_id }),
		...(relation && { 'm.relates_to': relation }),
	};
}

export async function findMatrixQuote(room: IRoomNativeFederated, userId: string, eventId: string): Promise<IMessage | null> {
	const row = await Messages.findOneByFederationId(eventId);
	if (
		!row ||
		row.rid !== room._id ||
		row._hidden ||
		row.private ||
		row.temp ||
		'editedAt' in row ||
		row.t !== 'e2e' ||
		row.msg !== '' ||
		row.federation?.eventId !== eventId ||
		row.federation.version !== 1 ||
		!row.federation.sender ||
		row.content?.algorithm !== 'm.megolm.v1.aes-sha2' ||
		!isMatrixOriginalRelation(row.tmid, row.content['m.relates_to'])
	)
		return null;

	const { sender, originServerTs, replacement, replacementRevision } = row.federation;
	const content = await visibleEnvelope(room, userId, eventId, sender, row.content);
	if (!content) return null;
	const federation: NonNullable<IMessage['federation']> = { eventId, version: 1, sender, originServerTs };
	if (replacementRevision !== undefined) federation.replacementRevision = replacementRevision;
	if (replacement) {
		const relation = replacement.content['m.relates_to'];
		if (
			replacement.sender !== sender ||
			replacement.eventId === eventId ||
			!eventIdPattern.test(replacement.eventId) ||
			relation?.rel_type !== 'm.replace' ||
			relation.event_id !== eventId ||
			Object.keys(relation).length !== 2
		)
			return null;
		const edit = await visibleEnvelope(room, userId, replacement.eventId, sender, replacement.content);
		if (!edit) return null;
		federation.replacement = { eventId: replacement.eventId, sender, originServerTs: replacement.originServerTs, content: edit };
	}

	const { _id, rid, ts, _updatedAt, tmid, u } = row;
	return {
		_id,
		rid,
		ts,
		_updatedAt,
		...(tmid && { tmid }),
		u: { _id: u._id, username: u.username, name: u.name },
		t: 'e2e',
		e2e: 'pending',
		msg: '',
		content,
		federation,
	};
}
