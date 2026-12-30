import { ClientSafeError } from '@rocket.chat/core-services';
import { isMessageFromMatrixFederation, isRoomNativeFederated, type IMessage } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-matrix';
import { Messages, Rooms } from '@rocket.chat/models';

import { notifyOnMessageChange } from '../notifyListener';

const megolm = 'm.megolm.v1.aes-sha2';

async function loadOriginal(original: IMessage) {
	const saved = await Messages.findOneById(original._id, { readPreference: 'primary' });
	if (
		!saved ||
		saved._hidden ||
		saved.t !== 'e2e' ||
		saved.msg !== '' ||
		'editedAt' in saved ||
		saved.content?.algorithm !== megolm ||
		saved.content['m.relates_to']?.rel_type === 'm.replace' ||
		saved.rid !== original.rid ||
		saved.u._id !== original.u._id ||
		!isMessageFromMatrixFederation(saved) ||
		saved.federation.eventId !== original.federation?.eventId ||
		saved.federation.sender !== original.federation?.sender
	) {
		throw new ClientSafeError('error-not-allowed', 'Matrix edit target is no longer available');
	}
	return saved;
}

/** An edit changes only the visible ciphertext, never the identity of the original event. */
export async function refreshMatrixReplacement(original: IMessage): Promise<IMessage> {
	const { sender, eventId } = original.federation ?? {};
	const room = await Rooms.findOneById(original.rid, { projection: { t: 1, federated: 1, federation: 1 }, readPreference: 'primary' });
	if (
		!sender ||
		!eventId ||
		!room ||
		!isRoomNativeFederated(room) ||
		(room.t !== 'd' && room.t !== 'p') ||
		!room.federation.mrid ||
		room.federation.encryption?.algorithm !== megolm
	) {
		throw new ClientSafeError('error-not-allowed', 'Matrix edit target is no longer available');
	}

	let current = await loadOriginal(original);
	let changed = false;
	for (;;) {
		const winner = await federationSDK.getLatestEncryptedReplacement(room.federation.mrid, eventId, sender);
		if (winner?.eventId === current.federation.replacement?.eventId) {
			if (!changed) return current;

			// A later edit or deletion owns the notification if it superseded this revision.
			const saved = await loadOriginal(original);
			if (saved.federation.replacementRevision === current.federation.replacementRevision) {
				await notifyOnMessageChange({ id: saved._id, data: saved });
			}
			return saved;
		}

		// A redaction can see no projected edit while an older graph read is still in flight.
		const updated = await Messages.setMatrixReplacement(current, winner);
		changed = Boolean(updated);
		current = updated && isMessageFromMatrixFederation(updated) ? updated : await loadOriginal(original);
	}
}
