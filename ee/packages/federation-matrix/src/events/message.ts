import { FederationMatrix, Message } from '@rocket.chat/core-services';
import type { IEncryptedContentFederation } from '@rocket.chat/core-typings';
import { federationSDK, type PduForType } from '@rocket.chat/federation-sdk';
import { Logger } from '@rocket.chat/logger';
import { Users, Rooms, Messages } from '@rocket.chat/models';

import { getUsernameServername } from '../helpers/getUsernameServername';
import { hasPrivateMegolmMembership, syncRoomEncryption } from './room';

const logger = new Logger('federation-matrix:message');

function hasMegolmSession(content: PduForType<'m.room.encrypted'>['content']): content is typeof content & IEncryptedContentFederation {
	return content.algorithm === 'm.megolm.v1.aes-sha2' && Boolean(content.ciphertext && content.session_id);
}

async function refreshOriginal(roomId: string, eventId: string, sender?: string) {
	const original = await Messages.findOneByFederationId(eventId);
	if (
		!original ||
		original._hidden ||
		original.t !== 'e2e' ||
		!original.federation?.sender ||
		(sender && original.federation.sender !== sender)
	) {
		return;
	}
	const room = await Rooms.findOneFederatedByMrid(roomId, { projection: { _id: 1 } });
	if (room?._id === original.rid) {
		await Message.refreshMatrixReplacement(original);
	}
}

export function message() {
	federationSDK.eventEmitterService.on('homeserver.matrix.message', async (event) => {
		try {
			const room = await Rooms.findOneFederatedByMrid(event.event.room_id, { projection: { federation: 1 } });
			if (!room || room.federation?.encryption) {
				return;
			}
			const state = await federationSDK.findStateAtEvent(event.event_id);
			if (!state.has('m.room.create:') || state.has('m.room.encryption:')) {
				return;
			}
			await FederationMatrix.saveFederationMessage(event);
		} catch (err) {
			logger.error({ msg: 'Error processing Matrix message', err });
		}
	});

	federationSDK.eventEmitterService.on('homeserver.matrix.encrypted', async ({ event, event_id: eventId }) => {
		try {
			const { content, sender, room_id: roomId } = event;
			if (!hasMegolmSession(content)) {
				return;
			}

			const [, , local] = getUsernameServername(sender, federationSDK.getConfig('serverName'));
			if (local) {
				return;
			}

			const relation = content['m.relates_to'];
			if (relation?.rel_type === 'm.replace') {
				if (typeof relation.event_id === 'string' && relation.event_id) {
					await refreshOriginal(roomId, relation.event_id, sender);
				}
				return;
			}
			const existing = await Messages.findOneByFederationId(eventId);
			if (existing) {
				if (!existing._hidden && existing.t === 'e2e' && existing.federation?.sender === sender) {
					await Message.refreshMatrixReplacement(existing);
				}
				return;
			}

			const user = await Users.findOneByUsername(sender, { projection: { _id: 1 } });
			if (!user) {
				throw new Error(`User not found for sender: ${sender}`);
			}

			const room = await Rooms.findOneFederatedByMrid(roomId, { projection: { _id: 1, t: 1, federation: 1 } });
			if (!room) {
				throw new Error(`No mapped room found for room_id: ${roomId}`);
			}
			// History belongs to the members at the event, even if its author has since left.
			const state = await federationSDK.findStateAtEvent(eventId);
			if (!hasPrivateMegolmMembership(room.t, state, sender)) {
				return;
			}
			if (!room.federation?.encryption) {
				await syncRoomEncryption(roomId);
			}

			let thread;
			if (relation?.rel_type === 'm.thread') {
				if (!relation.event_id) return;
				const root = await Messages.findOneByFederationId(relation.event_id);
				if (
					!root ||
					root.rid !== room._id ||
					root.tmid ||
					root._hidden ||
					root.t !== 'e2e' ||
					root.content?.algorithm !== 'm.megolm.v1.aes-sha2'
				)
					return;
				const parent = root.content['m.relates_to'];
				if (parent && (Object.keys(parent).length !== 1 || !parent['m.in_reply_to'])) return;
				thread = { tmid: root._id, tshow: !root.tcount };
			}
			const original = await Message.saveMessageFromFederation({
				fromId: user._id,
				rid: room._id,
				encrypted: { sender, content },
				federation_event_id: eventId,
				thread,
				ts: new Date(event.origin_server_ts),
			});
			// An edit may have arrived before its target was visible in Rocket.Chat.
			await Message.refreshMatrixReplacement(original);
		} catch (err) {
			logger.error({ msg: 'Error processing Matrix message', err });
		}
	});

	federationSDK.eventEmitterService.on('homeserver.matrix.redaction', async ({ event, redacts, replacementOf }) => {
		try {
			if (replacementOf) {
				await refreshOriginal(event.room_id, replacementOf);
				return;
			}
			const redactedEventId = redacts || event.redacts;
			if (!redactedEventId) {
				logger.debug('No redacts field in redaction event');
				return;
			}

			const messageEvent = await FederationMatrix.getEventById(redactedEventId);
			if (messageEvent?.event.type !== 'm.room.message' && messageEvent?.event.type !== 'm.room.encrypted') {
				logger.debug({ msg: 'Event is not a message event', eventId: redactedEventId });
				return;
			}

			if (messageEvent.event.room_id !== event.room_id) {
				return;
			}

			const rcMessage = await Messages.findOneByFederationId(redactedEventId);
			if (!rcMessage || rcMessage.t === 'rm' || rcMessage._hidden) {
				logger.debug({ msg: 'No active RC message found for event', eventId: redactedEventId });
				return;
			}
			const [internalUsername] = getUsernameServername(event.sender, federationSDK.getConfig('serverName'));
			const user = await Users.findOneByUsername(internalUsername);
			if (!user) {
				logger.debug({ msg: 'User not found', username: internalUsername });
				return;
			}

			await Message.deleteMessage(user, rcMessage);
		} catch (err) {
			logger.error({ msg: 'Failed to process Matrix removal redaction', err });
		}
	});
}
