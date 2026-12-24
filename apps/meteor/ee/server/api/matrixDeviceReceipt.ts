import { createHash } from 'node:crypto';

import type { IRoomNativeFederated, IUser } from '@rocket.chat/core-typings';
import { MatrixLocalSends, Messages } from '@rocket.chat/models';
import type { MatrixRoomOperations } from '@rocket.chat/rest-typings';
import Ajv from 'ajv';

import { isMatrixOriginalRelation } from '../../../server/lib/messages/matrixEnvelope';
import { matrixMessageDigest } from '../../../server/lib/messages/matrixLocalSend';

type Delivery = MatrixRoomOperations['delivery'];
const identifier = { type: 'string', pattern: '^[!-~]{1,255}$' };

// Coercing either identifier could authorize a retry for the wrong message.
export const isMatrixReceiptRequest = new Ajv().compile<Delivery['body']>({
	type: 'object',
	properties: { messageId: identifier, sessionId: identifier, ciphertextHash: { type: 'string', pattern: '^[a-f0-9]{64}$' } },
	required: ['messageId', 'sessionId', 'ciphertextHash'],
	additionalProperties: false,
});

function matchesCiphertext(ciphertext: unknown, digest: string) {
	return typeof ciphertext === 'string' && ciphertext.length > 0 && createHash('sha256').update(ciphertext).digest('hex') === digest;
}

/** Accepted means Rocket.Chat owns delivery, not that every recipient has the event. */
export async function matrixDeliveryStatus(
	room: IRoomNativeFederated,
	user: Pick<IUser, '_id' | 'username'>,
	sender: string,
	deviceId: string,
	{ messageId, sessionId, ciphertextHash }: Delivery['body'],
): Promise<Delivery['result']['status']> {
	// Projection can retire the admission between reads. Never pair a pre-projection message with a post-projection queue.
	const pending = await MatrixLocalSends.findOneById(messageId, { readPreference: 'primary' });
	const message = await Messages.findOneById(messageId, {
		readPreference: 'primary',
		projection: {
			'rid': 1,
			'u': 1,
			'ts': 1,
			'tmid': 1,
			'tshow': 1,
			'content': 1,
			't': 1,
			'msg': 1,
			'_hidden': 1,
			'private': 1,
			'temp': 1,
			'editedAt': 1,
			'federation.eventId': 1,
			'federation.sender': 1,
			'federation.version': 1,
		},
	});
	if (!message) {
		if (pending || (await Messages.trashFindOneById(messageId, { readPreference: 'primary', projection: { _id: 1 } }))) return 'conflict';
		return 'absent';
	}

	const { content, federation } = message;
	if (
		message.rid !== room._id ||
		message.u._id !== user._id ||
		message.u.username !== user.username ||
		message._hidden ||
		message.private ||
		message.temp ||
		'editedAt' in message ||
		message.t !== 'e2e' ||
		message.msg !== '' ||
		content?.algorithm !== 'm.megolm.v1.aes-sha2' ||
		content.session_id !== sessionId ||
		(content.device_id !== undefined && content.device_id !== deviceId) ||
		!isMatrixOriginalRelation(message.tmid, content['m.relates_to']) ||
		!matchesCiphertext(content.ciphertext, ciphertextHash)
	)
		return 'conflict';

	if (
		pending &&
		(pending.edit ||
			pending.roomId !== room.federation.mrid ||
			pending.sender !== sender ||
			pending.deviceId !== deviceId ||
			pending.digest !== matrixMessageDigest(message))
	)
		return 'conflict';
	if (federation) {
		return federation.version === 1 && federation.sender === sender && /^\$[A-Za-z0-9_.:+/-]{1,254}$/.test(federation.eventId)
			? 'accepted'
			: 'conflict';
	}
	return pending ? 'accepted' : 'conflict';
}
