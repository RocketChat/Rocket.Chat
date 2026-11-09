import type { MatrixRTCLiveKitTransport } from '@rocket.chat/core-typings';

import { MATRIXRTC_ROOM_CALL_SLOT_ID } from './derive.js';

/** A device's membership as room state, one per device: what Element Call announces in its default mode. */
export const CALL_MEMBER_EVENT_TYPE = 'org.matrix.msc3401.call.member';

/** A ring, or a quieter notification, about a call. */
export const RTC_NOTIFICATION_EVENT_TYPES = ['org.matrix.msc4075.rtc.notification', 'm.rtc.invite'] as const;

export const RTC_DECLINE_EVENT_TYPES = ['org.matrix.msc4310.rtc.decline', 'm.rtc.decline'] as const;

/** js-sdk's `membershipEventExpiryMs`: a compatibility membership's `expires` grows by this on every refresh. */
export const COMPAT_MEMBERSHIP_EXPIRY_MS = 4 * 60 * 60_000;

export const RING_LIFETIME_MS = 90_000;

/** MSC4075 caps how long a notification may ring. */
export const MAX_NOTIFICATION_LIFETIME_MS = 120_000;

/** A raised hand is this reaction to the raiser's own membership; lowering it redacts the reaction. */
export const RAISED_HAND_REACTION_KEY = '🖐️';

/** A reaction in a call, which Element Call shows over the reacting member's tile. */
export const CALL_REACTION_EVENT_TYPE = 'io.element.call.reaction';

/** The furthest past its event a membership can count: a refresh adds one expiry period to one close to its end. */
const MAX_MEMBERSHIP_VALIDITY_MS = 2 * COMPAT_MEMBERSHIP_EXPIRY_MS;

/** As long as a reaction this server sends may be: one emoji with its modifiers and joiners. */
const MAX_CALL_REACTION_LENGTH = 32;

/** Beyond this gap between `sender_ts` and `origin_server_ts`, Element Web trusts the server's clock. */
const SENDER_CLOCK_TOLERANCE_MS = 15_000;

/** Room versions in which a state key starting with a user id is owned by that user (MSC3757, MSC3779). */
const OWNED_STATE_KEY_ROOM_VERSIONS = /^org\.matrix\.msc(3757|3779)\b/;

export type CallIntent = 'audio' | 'video';

/** The part of a PDU the parsers read. */
export type MatrixRTCPdu = {
	sender: string;
	content: Record<string, unknown>;
	origin_server_ts: number;
};

/** A member of a session, as one event announces them. */
export type AnnouncedMembership = {
	userId: string;
	deviceId: string;
	/** Its `membershipID`, or one made of the user and device for a membership without one. */
	memberId: string;
	slotId: string;
	/** The one the member publishes on. */
	transport: MatrixRTCLiveKitTransport;
	callIntent?: CallIntent;
	joinedAt: number;
	expiresAt: number;
};

export type RtcNotification = {
	kind: 'ring' | 'notification';
	slotId: string;
	userIds: string[];
	roomMention: boolean;
	/** The caller's own membership event. */
	membershipEventId: string;
	/** When the caller rang, by the clock Element Web trusts. */
	sentAt: number;
	lifetime: number;
	callIntent?: CallIntent;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === 'string';

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(isString);

const isAbsentOr = (value: unknown, check: (value: unknown) => boolean): boolean => value === undefined || check(value);

const isTyped = (value: unknown): boolean => isRecord(value) && isString(value.type);

const callIntentOf = (value: unknown): CallIntent | undefined => (value === 'audio' || value === 'video' ? value : undefined);

/**
 * Undefined for any other kind of transport, or one that names no token service: an SFU announced only by its
 * address is reached through MSC4195, which this server does not take part in.
 */
const liveKitTransportOf = (value: unknown): MatrixRTCLiveKitTransport | undefined => {
	if (!isRecord(value) || value.type !== 'livekit' || !isString(value.livekit_service_url) || !value.livekit_service_url) {
		return undefined;
	}

	return { type: 'livekit', serviceUrl: value.livekit_service_url };
};

type CompatContent = {
	'device_id': string;
	'call_id': string;
	'application': string;
	'focus_active': { type: string };
	'foci_preferred'?: Record<string, unknown>[];
	'created_ts'?: number;
	'expires'?: unknown;
	'membershipID'?: unknown;
	'm.call.intent'?: string;
};

/** js-sdk's `checkSessionsMembershipData`. */
const isCompatContent = (content: Record<string, unknown>): content is CompatContent =>
	isString(content.device_id) &&
	isString(content.call_id) &&
	isString(content.application) &&
	isTyped(content.focus_active) &&
	isAbsentOr(content.foci_preferred, (value) => Array.isArray(value) && value.every(isTyped)) &&
	isAbsentOr(content.created_ts, isNumber) &&
	isAbsentOr(content.scope, isString) &&
	isAbsentOr(content['m.call.intent'], isString) &&
	isAbsentOr(content.capabilities, isStringArray);

/**
 * The member a compatibility state event announces, or undefined when it announces none: a leave (`{}`), the pre-2024
 * form, content js-sdk rejects, or a member publishing on no LiveKit SFU.
 */
export function parseCompatMembership(event: MatrixRTCPdu, now = Date.now()): AnnouncedMembership | undefined {
	const { content, sender } = event;
	if (!isCompatContent(content)) {
		return undefined;
	}

	const transport = liveKitTransportOf(content.foci_preferred?.[0]);
	if (!transport) {
		return undefined;
	}

	// The sender's server sets every time here: one from the future, or a membership counting for longer than any
	// refresh would make it, would keep its member in the call long after they stopped renewing it.
	const sentAt = Math.min(event.origin_server_ts, now);
	const joinedAt = Math.min(content.created_ts ?? sentAt, sentAt);
	const expires = isNumber(content.expires) ? content.expires : COMPAT_MEMBERSHIP_EXPIRY_MS;
	const expiresAt = Math.min(joinedAt + expires, sentAt + MAX_MEMBERSHIP_VALIDITY_MS);

	return {
		userId: sender,
		deviceId: content.device_id,
		memberId: isString(content.membershipID) ? content.membershipID : `${sender}:${content.device_id}`,
		// js-sdk reads an empty call id as the room-wide slot.
		slotId: `${content.application}#${content.call_id || 'ROOM'}`,
		transport,
		callIntent: callIntentOf(content['m.call.intent']),
		joinedAt,
		expiresAt,
	};
}

/** Undefined for a withdrawn notification, and for one Element Web would not show: without its `m.reference`. */
export function parseRtcNotification(event: MatrixRTCPdu): RtcNotification | undefined {
	const { content } = event;
	const relation = content['m.relates_to'];
	const { notification_type: kind, slot_id: slotId, sender_ts: senderTs, lifetime } = content;

	if (!isRecord(relation) || relation.rel_type !== 'm.reference' || !isString(relation.event_id)) {
		return undefined;
	}

	if ((kind !== 'ring' && kind !== 'notification') || !isString(slotId) || !isNumber(senderTs) || !isNumber(lifetime)) {
		return undefined;
	}

	if (!Number.isInteger(lifetime) || lifetime <= 0 || lifetime > MAX_NOTIFICATION_LIFETIME_MS) {
		return undefined;
	}

	const mentions = isRecord(content['m.mentions']) ? content['m.mentions'] : {};

	return {
		kind,
		slotId,
		userIds: isStringArray(mentions.user_ids) ? mentions.user_ids : [],
		roomMention: mentions.room === true,
		membershipEventId: relation.event_id,
		sentAt: Math.abs(senderTs - event.origin_server_ts) < SENDER_CLOCK_TOLERANCE_MS ? senderTs : event.origin_server_ts,
		lifetime,
		callIntent: callIntentOf(content['m.call.intent']),
	};
}

export const isNotificationLive = ({ sentAt, lifetime }: Pick<RtcNotification, 'sentAt' | 'lifetime'>, now: number): boolean =>
	now - sentAt <= lifetime;

export function parseRtcDecline(event: MatrixRTCPdu): { notificationEventId: string } | undefined {
	const relation = event.content['m.relates_to'];
	if (!isRecord(relation) || relation.rel_type !== 'm.reference' || !isString(relation.event_id)) {
		return undefined;
	}

	return { notificationEventId: relation.event_id };
}

/** The state key of a device's compatibility membership in the room-wide slot. */
export const compatMembershipStateKey = (userId: string, deviceId: string, roomVersion: string): string => {
	const stateKey = `${userId}_${deviceId}_m.call`;

	// Elsewhere a state key starting with `@` must be the sender's own id, so it gets a prefix.
	return OWNED_STATE_KEY_ROOM_VERSIONS.test(roomVersion) ? stateKey : `_${stateKey}`;
};

/**
 * A compatibility membership in the room-wide slot. A refresh pins `createdTs` to the first announcement and grows
 * `expires`, since identical state would be a no-op.
 */
export const buildCompatMembership = ({
	userId,
	deviceId,
	serviceUrl,
	expires,
	createdTs,
	callIntent,
}: {
	userId: string;
	deviceId: string;
	serviceUrl: string;
	expires: number;
	createdTs?: number;
	callIntent?: CallIntent;
}): Record<string, unknown> => ({
	application: 'm.call',
	call_id: '',
	scope: 'm.room',
	device_id: deviceId,
	membershipID: `${userId}:${deviceId}`,
	expires,
	...(createdTs !== undefined && { created_ts: createdTs }),
	...(callIntent && { 'm.call.intent': callIntent }),
	focus_active: { type: 'livekit', focus_selection: 'multi_sfu' },
	foci_preferred: [{ type: 'livekit', livekit_service_url: serviceUrl }],
});

export const buildCompatMembershipLeave = (): Record<string, unknown> => ({});

/** Mentions the callees by id: a caller without `notifications.room` power is heard only through `user_ids`. */
export const buildRtcNotification = ({
	kind,
	userIds,
	membershipEventId,
	senderTs,
	callIntent,
}: {
	kind: RtcNotification['kind'];
	userIds: string[];
	membershipEventId: string;
	senderTs: number;
	callIntent?: CallIntent;
}): Record<string, unknown> => ({
	'slot_id': MATRIXRTC_ROOM_CALL_SLOT_ID,
	'm.mentions': { user_ids: userIds },
	'notification_type': kind,
	'm.relates_to': { rel_type: 'm.reference', event_id: membershipEventId },
	'sender_ts': senderTs,
	'lifetime': RING_LIFETIME_MS,
	...(callIntent && { 'm.call.intent': callIntent }),
});

export const buildRtcDecline = (notificationEventId: string): Record<string, unknown> => ({
	'm.relates_to': { rel_type: 'm.reference', event_id: notificationEventId },
});

/** Clients differ on the emoji presentation selector, so a raised hand is told by the hand alone. */
const isRaisedHandKey = (key: unknown): boolean =>
	isString(key) && key.replace(/\uFE0F/g, '') === RAISED_HAND_REACTION_KEY.replace(/\uFE0F/g, '');

/** The membership a reaction raises its sender's hand on, if it is a raised hand at all. */
export function parseRaisedHand(event: MatrixRTCPdu): { membershipEventId: string } | undefined {
	const relation = event.content['m.relates_to'];
	if (!isRecord(relation) || relation.rel_type !== 'm.annotation' || !isString(relation.event_id) || !isRaisedHandKey(relation.key)) {
		return undefined;
	}

	return { membershipEventId: relation.event_id };
}

/** A call reaction and the membership of the member it is from. Element Call shows only its first character. */
export function parseCallReaction(event: MatrixRTCPdu): { membershipEventId: string; emoji: string } | undefined {
	const relation = event.content['m.relates_to'];
	const { emoji } = event.content;
	if (
		!isRecord(relation) ||
		relation.rel_type !== 'm.reference' ||
		!isString(relation.event_id) ||
		!isString(emoji) ||
		!emoji.trim() ||
		[...emoji].length > MAX_CALL_REACTION_LENGTH
	) {
		return undefined;
	}

	return { membershipEventId: relation.event_id, emoji };
}

export const buildCallReaction = (membershipEventId: string, emoji: string): Record<string, unknown> => ({
	'm.relates_to': { rel_type: 'm.reference', event_id: membershipEventId },
	emoji,
});
