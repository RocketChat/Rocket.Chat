import { ClientSafeError } from '@rocket.chat/core-services';
import type { IEncryptedContentFederation, IMessage, IRoom, MatrixThreadRelation } from '@rocket.chat/core-typings';
import { isRoomNativeFederated } from '@rocket.chat/core-typings';
import { Messages } from '@rocket.chat/models';
import { makeFunction } from '@rocket.chat/patch-injection';

const fields = { algorithm: true, session_id: true, ciphertext: true, sender_key: true, device_id: true };
const megolm = 'm.megolm.v1.aes-sha2';

/** Only the federation provider can confirm the sending device and current recipients. */
export const isCurrentMatrixAudience = makeFunction(
	async (
		_room: IRoom,
		_username: string,
		_device: { id: string; revision: string },
		_audience: string,
		_membership?: string,
	): Promise<boolean> => false,
);

function hasClearMatrixFields(message: Partial<IMessage>) {
	return (
		'body' in message ||
		'formatted_body' in message ||
		'm.new_content' in message ||
		'm.relates_to' in message ||
		'm.in_reply_to' in message ||
		'message_link' in message
	);
}

function hasClearContent(message: Partial<IMessage> & { text?: string }) {
	return Boolean(
		hasClearMatrixFields(message) ||
		message.msg ||
		message.text ||
		message.matrixMedia !== undefined ||
		message.attachments?.length ||
		message.file ||
		message.fileUpload ||
		message.files?.length ||
		message.blocks?.length ||
		message.urls?.length ||
		message.md?.length ||
		message.html ||
		message.mentions?.length ||
		message.channels?.length ||
		message.e2eMentions ||
		message.customFields ||
		message.location ||
		message.alias ||
		message.avatar ||
		message.emoji,
	);
}

function isEventId(value: unknown): value is string {
	return typeof value === 'string' && /^\$[A-Za-z0-9_.:+/-]{1,254}$/.test(value);
}

function isReplyTarget(value: unknown): value is MatrixThreadRelation['m.in_reply_to'] {
	return !!value && typeof value === 'object' && Object.keys(value).length === 1 && 'event_id' in value && isEventId(value.event_id);
}

function isRichReply(value: unknown): value is Pick<MatrixThreadRelation, 'm.in_reply_to'> {
	return (
		!!value &&
		typeof value === 'object' &&
		Object.keys(value).length === 1 &&
		'm.in_reply_to' in value &&
		isReplyTarget(value['m.in_reply_to'])
	);
}

type IncomingThread = Pick<MatrixThreadRelation, 'rel_type' | 'event_id'> & {
	'is_falling_back'?: boolean;
	'm.in_reply_to'?: MatrixThreadRelation['m.in_reply_to'];
};

function isThreadRelation(value: Record<string, unknown> | undefined): value is IncomingThread {
	if (value?.rel_type !== 'm.thread' || !isEventId(value.event_id)) return false;
	if (value.is_falling_back !== undefined && typeof value.is_falling_back !== 'boolean') return false;
	const target = value['m.in_reply_to'];
	if (target !== undefined && !isReplyTarget(target)) return false;
	return Object.keys(value).every(
		(key) => key === 'rel_type' || key === 'event_id' || key === 'is_falling_back' || key === 'm.in_reply_to',
	);
}

function isEnvelopeField(room: IRoom, key: string, value: unknown, inbound: boolean): boolean {
	if (key !== 'm.relates_to') return Object.hasOwn(fields, key) && typeof value === 'string';
	if (!value || typeof value !== 'object') return false;
	if (!('rel_type' in value)) return isRichReply(value);
	if (value.rel_type === 'm.thread') {
		return isThreadRelation(value) && (inbound || (value.is_falling_back !== undefined && !!value['m.in_reply_to']));
	}
	return (
		Object.keys(value).length === 2 &&
		(value.rel_type === 'm.replace' || (room.t === 'd' && value.rel_type === 'm.reference')) &&
		'event_id' in value &&
		isEventId(value.event_id)
	);
}

/** Replies are messages in their own right; edits and verification events are not. */
export function isMatrixOriginalRelation(tmid: IMessage['tmid'], relation: IEncryptedContentFederation['m.relates_to']) {
	return tmid ? isThreadRelation(relation) : relation === undefined || isRichReply(relation);
}

function isLiveTarget(
	target: IMessage | null,
	rid: string,
	eventId: string,
): target is IMessage & { content: IEncryptedContentFederation } {
	return (
		!!target &&
		target.rid === rid &&
		!target._hidden &&
		!target.private &&
		!target.temp &&
		!('editedAt' in target) &&
		target.t === 'e2e' &&
		target.msg === '' &&
		target.federation?.version === 1 &&
		!!target.federation.sender &&
		target.federation.eventId === eventId &&
		target.content?.algorithm === megolm &&
		!!target.content.ciphertext &&
		!!target.content.session_id &&
		isMatrixOriginalRelation(target.tmid, target.content['m.relates_to'])
	);
}

export async function requireLocalMatrixQuote(relation: Record<string, unknown>, rid: string) {
	if (!isRichReply(relation)) return;
	const target = relation['m.in_reply_to'].event_id;
	if (!isLiveTarget(await Messages.findOneByFederationId(target), rid, target)) {
		throw new ClientSafeError('error-not-allowed', 'Expected a live Matrix message in this room');
	}
}

/** An explicit quote or a fallback cannot select a different thread. */
export async function requireMatrixThread(message: IMessage, room: IRoom, inbound: boolean) {
	const { tmid, content } = message;
	if (!tmid || content?.algorithm !== megolm) return;
	const relation = content['m.relates_to'];
	const invalid = () => new ClientSafeError('error-not-allowed', 'Expected a live Matrix thread in this room');
	if (!isThreadRelation(relation)) throw invalid();
	const root = await Messages.findOneById(tmid, { readPreference: 'primary' });
	if (!isLiveTarget(root, room._id, relation.event_id) || root.tmid) throw invalid();
	const targetId = relation['m.in_reply_to']?.event_id;
	if (!targetId || targetId === relation.event_id) return;
	// An inbound quote can precede its target or survive its redaction. Only the root determines routing.
	if (inbound && relation.is_falling_back !== true) return;
	const target = await Messages.findOneByFederationId(targetId);
	if (!isLiveTarget(target, room._id, targetId) || target.tmid !== tmid || target.content['m.relates_to']?.event_id !== relation.event_id)
		throw invalid();
}

function hasValidRouting(message: Partial<IMessage>, content: IEncryptedContentFederation, inbound: boolean) {
	const relation = content['m.relates_to']?.rel_type;
	if (inbound ? relation === 'm.replace' : message.federation) return false;
	if (message.tshow && !message.tmid) return false;
	// A reply can arrive for a thread that has no encrypted root here. It is kept outside the thread.
	return message.tmid ? relation === 'm.thread' : inbound || relation !== 'm.thread';
}

function hasValidFields(room: IRoom, message: Partial<IMessage>, content: IEncryptedContentFederation, inbound: boolean) {
	const relation = content['m.relates_to'];
	const strict = !inbound || message.tmid || relation?.rel_type === 'm.thread' || relation?.['m.in_reply_to'] !== undefined;
	return !strict || Object.entries(content).every(([key, value]) => isEnvelopeField(room, key, value, inbound));
}

/** Never save clear text or a native room key payload as a Matrix encrypted message. */
export function requireMatrixEnvelope(
	room: IRoom,
	message: Partial<IMessage> & { text?: string },
	inbound: boolean,
	previewUrls?: string[],
) {
	if (room.federation && !isRoomNativeFederated(room)) {
		throw new ClientSafeError('error-not-allowed', 'Waiting for Matrix room provisioning');
	}
	const encryption = room.federation?.encryption;
	const { content } = message;
	if (!encryption && content?.algorithm !== megolm) {
		return;
	}

	if (
		(room.t !== 'd' && room.t !== 'p') ||
		!room.federated ||
		!room.federation?.mrid ||
		encryption?.algorithm !== megolm ||
		message.t !== 'e2e' ||
		content?.algorithm !== megolm ||
		typeof content.ciphertext !== 'string' ||
		!content.ciphertext ||
		typeof content.session_id !== 'string' ||
		!content.session_id ||
		hasClearContent(message) ||
		previewUrls?.length ||
		!hasValidRouting(message, content, inbound) ||
		!hasValidFields(room, message, content, inbound)
	) {
		throw new ClientSafeError('error-not-allowed', 'Expected a Matrix encrypted message', { method: 'sendMessage' });
	}
	message.e2e = 'pending';
}
