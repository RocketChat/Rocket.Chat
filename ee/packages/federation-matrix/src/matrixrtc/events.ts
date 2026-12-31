import type { MatrixRTCLiveKitTransport, MatrixRTCMode } from '@rocket.chat/core-typings';

import { MATRIXRTC_ROOM_CALL_SLOT_ID } from './derive';

/** A device's membership as room state, one per device: what Element Call announces in its default mode. */
export const CALL_MEMBER_EVENT_TYPE = 'org.matrix.msc3401.call.member';

/** A membership as a sticky event (MSC4354), one per join: the only name current js-sdk sends or reads. */
export const RTC_MEMBER_EVENT_TYPE = 'm.rtc.member';

/** Every name a sticky membership is read under: Element Call 0.26 and earlier send the unstable one. */
export const RTC_MEMBER_EVENT_TYPES = [RTC_MEMBER_EVENT_TYPE, 'org.matrix.msc4143.rtc.member'] as const;

/** A ring, or a quieter notification, about a call. */
export const RTC_NOTIFICATION_EVENT_TYPES = ['org.matrix.msc4075.rtc.notification', 'm.rtc.invite'] as const;

export const RTC_DECLINE_EVENT_TYPES = ['org.matrix.msc4310.rtc.decline', 'm.rtc.decline'] as const;

/** Servers clamp stickiness to this, whatever the event asks for. */
export const MAX_STICKY_DURATION_MS = 60 * 60_000;

export const MEMBERSHIP_STICKY_DURATION_MS = MAX_STICKY_DURATION_MS;

/** js-sdk's `membershipEventExpiryMs`: a compatibility membership's `expires` grows by this on every refresh. */
export const COMPAT_MEMBERSHIP_EXPIRY_MS = 4 * 60 * 60_000;

export const RING_LIFETIME_MS = 90_000;

/** MSC4075 caps how long a notification may ring. */
export const MAX_NOTIFICATION_LIFETIME_MS = 120_000;

/** Element keeps a notification sticky for 20 s past its lifetime. */
export const NOTIFICATION_STICKY_DURATION_MS = RING_LIFETIME_MS + 20_000;

export const DECLINE_STICKY_DURATION_MS = 120_000;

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
	/** Where MSC4354 puts the stickiness, unstable and stable. */
	msc4354_sticky?: unknown;
	sticky?: unknown;
};

/** A member of a session, as one event announces them. */
export type AnnouncedMembership = {
	form: MatrixRTCMode;
	userId: string;
	deviceId: string;
	/** `member.id`; for a compatibility membership, its `membershipID`. */
	memberId: string;
	slotId: string;
	/** The one the member publishes on. */
	transport: MatrixRTCLiveKitTransport;
	callIntent?: CallIntent;
	joinedAt: number;
	expiresAt: number;
};

/** What a sticky membership event does to the entry under its sticky key, which is the member id. */
export type RtcMembershipChange = ({ kind: 'join' } & AnnouncedMembership) | { kind: 'leave'; userId: string; memberId: string };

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

const isMatrixUserId = (value: string): boolean => /^@[^:\s]+:\S+$/.test(value);

const callIntentOf = (value: unknown): CallIntent | undefined => (value === 'audio' || value === 'video' ? value : undefined);

/** MSC4196's stable intents, and the bare ones Element Call 0.26 and earlier send. */
const STICKY_CALL_INTENTS = new Map<unknown, CallIntent>([
	['m.audio', 'audio'],
	['m.video', 'video'],
	['audio', 'audio'],
	['video', 'video'],
]);

const stickyCallIntentOf = (value: unknown): CallIntent | undefined => STICKY_CALL_INTENTS.get(value);

/** MSC4195's stable transport type, and the one that predates it. */
const LIVEKIT_TRANSPORT_TYPE = 'm.livekit';
const LEGACY_LIVEKIT_TRANSPORT_TYPE = 'livekit';

/**
 * Undefined for any other kind of transport, or one that names no token service: an SFU announced only by its
 * address is reached through MSC4195, which this server does not take part in.
 */
const liveKitTransportOf = (value: unknown, type: string): MatrixRTCLiveKitTransport | undefined => {
	if (!isRecord(value) || value.type !== type || !isString(value.livekit_service_url) || !value.livekit_service_url) {
		return undefined;
	}

	return { type: 'livekit', serviceUrl: value.livekit_service_url };
};

/** js-sdk's `selectLivekitTransport`: the first stable LiveKit transport, else the first legacy one. */
const selectLiveKitTransport = (published: unknown[]): MatrixRTCLiveKitTransport | undefined =>
	published.map((value) => liveKitTransportOf(value, LIVEKIT_TRANSPORT_TYPE)).find(Boolean) ??
	published.map((value) => liveKitTransportOf(value, LEGACY_LIVEKIT_TRANSPORT_TYPE)).find(Boolean);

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

	const transport = liveKitTransportOf(content.foci_preferred?.[0], LEGACY_LIVEKIT_TRANSPORT_TYPE);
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
		form: 'compatibility',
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

/** Undefined when absent, or when the unstable and stable keys disagree. */
const stickyKeyOf = (content: Record<string, unknown>): string | undefined => {
	const { msc4354_sticky_key: unstable, sticky_key: stable } = content;
	if (unstable !== undefined && stable !== undefined && unstable !== stable) {
		return undefined;
	}

	const key = unstable ?? stable;
	return isString(key) ? key : undefined;
};

/**
 * When an event stops being sticky, as js-sdk computes it without a remaining TTL from the server. Undefined for an
 * event that is not sticky at all.
 */
export const stickyExpiryOf = (event: MatrixRTCPdu, now: number): number | undefined => {
	const sticky = [event.msc4354_sticky, event.sticky].find(isRecord);
	const duration = sticky?.duration_ms;
	if (!isNumber(duration) || !Number.isInteger(duration) || duration <= 0) {
		return undefined;
	}

	return Math.min(now, event.origin_server_ts) + Math.min(duration, MAX_STICKY_DURATION_MS);
};

type RtcJoinContent = {
	slot_id: string;
	application: Record<string, unknown> & { type: string };
	member: { user_id: string; device_id: string; id: string; membership?: 'join' };
	transports: { published: Record<string, unknown>[] };
};

/**
 * js-sdk's `checkRtcMembershipData`, as of v45 and as it was before: a join names its membership and what it can
 * subscribe to, and one from before that carries `versions` instead.
 */
const isRtcJoinContent = (content: Record<string, unknown>, sender: string): content is RtcJoinContent => {
	const { application, member, transports, slot_id: slotId } = content;

	const isCurrentForm = isRecord(member) && member.membership === 'join' && isRecord(transports) && isStringArray(transports.can_subscribe);
	const isPreviousForm =
		isRecord(member) &&
		member.membership === undefined &&
		isRecord(transports) &&
		isAbsentOr(transports.can_subscribe, isStringArray) &&
		isStringArray(content.versions);

	return (
		(isCurrentForm || isPreviousForm) &&
		isRecord(application) &&
		isString(application.type) &&
		!application.type.includes('#') &&
		isString(slotId) &&
		slotId.startsWith(`${application.type}#`) &&
		slotId.split('#').length === 2 &&
		isRecord(member) &&
		isString(member.user_id) &&
		isMatrixUserId(member.user_id) &&
		member.user_id === sender &&
		isString(member.device_id) &&
		isString(member.id) &&
		isRecord(transports) &&
		Array.isArray(transports.published) &&
		transports.published.every(isTyped)
	);
};

/**
 * What a sticky membership event does to the entry under its sticky key, or undefined for an event that cannot be
 * one: not sticky, or with no usable sticky key.
 *
 * Content that announces no member replaces the entry all the same, so it is a leave: the leave form itself, content
 * js-sdk rejects, a sticky key that is not the member id, or a member publishing on no LiveKit SFU.
 *
 * @param expiresAt the server's word on when the event stops being sticky, when it gave one.
 */
export function parseRtcMembership(
	event: MatrixRTCPdu,
	{ now, expiresAt }: { now: number; expiresAt?: number },
): RtcMembershipChange | undefined {
	const { content, sender } = event;

	const memberId = stickyKeyOf(content);
	const expiry = expiresAt ?? stickyExpiryOf(event, now);
	if (!memberId || expiry === undefined) {
		return undefined;
	}

	const leave = { kind: 'leave', userId: sender, memberId } as const;

	if (!isRtcJoinContent(content, sender) || content.member.id !== memberId) {
		return leave;
	}

	const transport = selectLiveKitTransport(content.transports.published);
	if (!transport) {
		return leave;
	}

	return {
		kind: 'join',
		form: 'matrix_2_0',
		userId: sender,
		deviceId: content.member.device_id,
		memberId,
		slotId: content.slot_id,
		transport,
		callIntent: stickyCallIntentOf(content.application.intent ?? content.application['m.call.intent']),
		joinedAt: Math.min(now, event.origin_server_ts),
		expiresAt: expiry,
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

/** js-sdk's `makeMyMembership`: a sticky membership in the room-wide slot, keyed by the member id. */
export const buildRtcMembership = ({
	userId,
	deviceId,
	memberId,
	transport,
	callIntent,
}: {
	userId: string;
	deviceId: string;
	memberId: string;
	transport: MatrixRTCLiveKitTransport;
	callIntent?: CallIntent;
}): Record<string, unknown> => ({
	slot_id: MATRIXRTC_ROOM_CALL_SLOT_ID,
	application: { type: 'm.call', ...(callIntent && { intent: `m.${callIntent}` }) },
	transports: {
		published: [{ type: LIVEKIT_TRANSPORT_TYPE, livekit_service_url: transport.serviceUrl }],
		can_subscribe: [LIVEKIT_TRANSPORT_TYPE],
	},
	member: { device_id: deviceId, user_id: userId, id: memberId, membership: 'join' },
	msc4354_sticky_key: memberId,
});

/** js-sdk's `makeMyLeftMembership`, sent with the same sticky duration as the join it ends. */
export const buildRtcMembershipLeave = (memberId: string): Record<string, unknown> => ({
	slot_id: MATRIXRTC_ROOM_CALL_SLOT_ID,
	member: { id: memberId, membership: 'leave' },
	msc4354_sticky_key: memberId,
});

/**
 * Mentions the callees by id: a caller without `notifications.room` power is heard only through `user_ids`. A sticky
 * ring carries its sticky key; a plain one has none.
 */
export const buildRtcNotification = ({
	kind,
	userIds,
	membershipEventId,
	senderTs,
	callIntent,
	sticky,
}: {
	kind: RtcNotification['kind'];
	userIds: string[];
	membershipEventId: string;
	senderTs: number;
	callIntent?: CallIntent;
	sticky: boolean;
}): Record<string, unknown> => ({
	'slot_id': MATRIXRTC_ROOM_CALL_SLOT_ID,
	'm.mentions': { user_ids: userIds },
	'notification_type': kind,
	'm.relates_to': { rel_type: 'm.reference', event_id: membershipEventId },
	'sender_ts': senderTs,
	'lifetime': RING_LIFETIME_MS,
	...(sticky && { msc4354_sticky_key: MATRIXRTC_ROOM_CALL_SLOT_ID }),
	...(callIntent && { 'm.call.intent': callIntent }),
});

export const buildRtcDecline = (notificationEventId: string, { sticky }: { sticky: boolean }): Record<string, unknown> => ({
	'm.relates_to': { rel_type: 'm.reference', event_id: notificationEventId },
	...(sticky && { msc4354_sticky_key: notificationEventId }),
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
