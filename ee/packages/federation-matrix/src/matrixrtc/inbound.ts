import { VideoConf } from '@rocket.chat/core-services';
import { getVideoConferenceMemberFederation, isRoomNativeFederated, isUserNativeFederated } from '@rocket.chat/core-typings';
import type { IMatrixRTCMembership, IRoomNativeFederated, IUser } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';
import type { HomeserverEventSignatures, RoomID } from '@rocket.chat/federation-sdk';
import { Logger } from '@rocket.chat/logger';
import { MatrixRTCMemberships, Rooms, Subscriptions, Users, VideoConference } from '@rocket.chat/models';

import { extractDomainFromMatrixUserId } from '../helpers/extractDomainFromMatrixUserId';
import { getOrCreateFederatedUser } from '../helpers/getOrCreateFederatedUser';
import { getUsernameServername } from '../helpers/getUsernameServername';
import { isMatrixRTCEnabled } from './config';
import { MATRIXRTC_ROOM_CALL_SLOT_ID } from './derive';
import {
	CALL_MEMBER_EVENT_TYPE,
	CALL_REACTION_EVENT_TYPE,
	RTC_DECLINE_EVENT_TYPES,
	RTC_MEMBER_EVENT_TYPES,
	RTC_NOTIFICATION_EVENT_TYPES,
	isNotificationLive,
	parseCallReaction,
	parseCompatMembership,
	parseRaisedHand,
	parseRtcDecline,
	parseRtcMembership,
	parseRtcNotification,
} from './events';
import type { AnnouncedMembership, RtcNotification } from './events';
import { remoteLiveKitIdentitiesFor } from './identities';
import { createKeyedQueue } from './keyedQueue';

const logger = new Logger('MatrixRTCInbound');

type MatrixEvent = HomeserverEventSignatures['homeserver.matrix.event'];

type ActiveStickyEvent = Awaited<ReturnType<typeof federationSDK.getActiveStickyEvents>>[number];

export type RemoteMembership = Omit<IMatrixRTCMembership, '_id' | '_updatedAt' | 'callId' | 'local'>;

/** A reaction is a passing moment: one this late, from a server catching up, is no longer worth showing. */
const REACTION_FRESHNESS_MS = 30_000;

/** The services a rebuild reports to may still be starting when calls first become possible. */
const STARTUP_REBUILD_DELAY_MS = 10_000;

const RTC_MEMBER_TYPES = new Set<string>(RTC_MEMBER_EVENT_TYPES);

const RTC_NOTIFICATION_TYPES = new Set<string>(RTC_NOTIFICATION_EVENT_TYPES);

const RTC_DECLINE_TYPES = new Set<string>(RTC_DECLINE_EVENT_TYPES);

const perRoom = createKeyedQueue();

/** Per room, the rebuild queued and not yet started: it covers whatever arrives before it starts. */
const queuedRebuilds = new Map<string, Promise<void>>();

const isOwnUser = (userId: string): boolean => extractDomainFromMatrixUserId(userId) === federationSDK.getConfig('serverName');

const isMembershipEvent = (type: string): boolean => type === CALL_MEMBER_EVENT_TYPE || RTC_MEMBER_TYPES.has(type);

const stickyKeyOf = ({ content }: ActiveStickyEvent['event']): unknown => content.msc4354_sticky_key ?? content.sticky_key;

/**
 * The entry js-sdk keeps for each `(type, sender, sticky key)`: the one sticky for longest, then the highest event
 * id. A leave is an entry too, which is how it supersedes the join it ends.
 */
const currentStickyEntries = (events: ActiveStickyEvent[]): ActiveStickyEvent[] => {
	const entries = new Map<string, ActiveStickyEvent>();

	for (const entry of events) {
		const stickyKey = stickyKeyOf(entry.event);
		if (typeof stickyKey !== 'string') {
			continue;
		}

		const key = JSON.stringify([entry.event.type, entry.event.sender, stickyKey]);
		const current = entries.get(key);
		if (!current || entry.expiresAt > current.expiresAt || (entry.expiresAt === current.expiresAt && entry.event_id > current.event_id)) {
			entries.set(key, entry);
		}
	}

	return [...entries.values()];
};

type Announcement = { membership: AnnouncedMembership; eventId: string; stateKey?: string };

/** Every member of another server the room announces in its call right now, in either form. */
async function readAnnouncements(mrid: RoomID, now: number): Promise<Announcement[]> {
	const state = await federationSDK.getLatestRoomState(mrid);

	const isJoined = (userId: string): boolean =>
		(state.get(`m.room.member:${userId}`)?.event.content as { membership?: unknown } | undefined)?.membership === 'join';

	const counts = ({ userId, slotId, expiresAt }: AnnouncedMembership): boolean =>
		!isOwnUser(userId) && isJoined(userId) && slotId === MATRIXRTC_ROOM_CALL_SLOT_ID && expiresAt > now;

	const announcements: Announcement[] = [];

	for (const pdu of state.values()) {
		if ((pdu.type as string) !== CALL_MEMBER_EVENT_TYPE || pdu.stateKey === undefined) {
			continue;
		}

		const membership = parseCompatMembership(pdu.event);
		if (membership && counts(membership)) {
			announcements.push({ membership, eventId: pdu.eventId, stateKey: pdu.stateKey });
		}
	}

	const stickyEvents = (
		await Promise.all(RTC_MEMBER_EVENT_TYPES.map((type) => federationSDK.getActiveStickyEvents(mrid, { type, now })))
	).flat();

	for (const { event, event_id: eventId, expiresAt } of currentStickyEntries(stickyEvents)) {
		const change = parseRtcMembership(event, { now, expiresAt });
		if (change?.kind === 'join' && counts(change)) {
			const { kind: _, ...membership } = change;
			announcements.push({ membership, eventId });
		}
	}

	return announcements;
}

async function toRemoteMembership(room: IRoomNativeFederated, { membership, eventId, stateKey }: Announcement): Promise<RemoteMembership> {
	const { form, userId, deviceId, memberId, slotId, transport, callIntent, joinedAt, expiresAt } = membership;
	const user = await getOrCreateFederatedUser(userId);

	return {
		rid: room._id,
		mrid: room.federation.mrid,
		slotId,
		mode: form,
		userId,
		uid: user._id,
		deviceId,
		memberId,
		...(stateKey !== undefined && { stateKey }),
		eventId,
		transport,
		serverName: extractDomainFromMatrixUserId(userId),
		...remoteLiveKitIdentitiesFor(membership),
		...(callIntent && { callIntent }),
		joinedAt: new Date(joinedAt),
		expiresAt: new Date(expiresAt),
	};
}

const keyOf = ({ mode, userId, stateKey, memberId }: Pick<IMatrixRTCMembership, 'mode' | 'userId' | 'stateKey' | 'memberId'>): string =>
	JSON.stringify(mode === 'compatibility' ? [userId, 'state', stateKey] : [userId, 'sticky', memberId]);

/**
 * Brings this server's record of the members other servers announce in a room's call in line with the room itself,
 * then the conference mirroring that call. Reading the room rather than the event in hand makes the order events
 * arrive in irrelevant.
 */
export async function rebuildRTCSession(room: IRoomNativeFederated): Promise<void> {
	const { mrid } = room.federation;

	const announcements = await readAnnouncements(mrid as RoomID, Date.now());
	const memberships = await Promise.all(announcements.map((announcement) => toRemoteMembership(room, announcement)));

	const announced = new Set(memberships.map(keyOf));
	const gone = (await MatrixRTCMemberships.findRemoteByRoom(mrid).toArray()).filter((membership) => !announced.has(keyOf(membership)));

	// Recorded in the conference's own turn: an ending decided meanwhile must see every member who could keep it going.
	await VideoConf.syncFederatedSession(
		room._id,
		{ mrid, slotId: MATRIXRTC_ROOM_CALL_SLOT_ID },
		{ memberships, goneIds: gone.map(({ _id }) => _id) },
	);
}

/** A rebuild still waiting to start covers whatever arrives before it does. */
const queueRebuild = (mrid: string, rebuild: () => Promise<void>): Promise<void> => {
	const queued = queuedRebuilds.get(mrid);
	if (queued) {
		return queued;
	}

	const run = perRoom(mrid, () => {
		queuedRebuilds.delete(mrid);
		return rebuild();
	});
	queuedRebuilds.set(mrid, run);

	return run;
};

/** Someone leaving the room leaves its call with it: js-sdk only counts members joined to the room. */
const isDepartureFromCall = async ({ event: { type, state_key: userId, content }, room_id: mrid }: MatrixEvent): Promise<boolean> =>
	type === 'm.room.member' &&
	content.membership !== 'join' &&
	typeof userId === 'string' &&
	!!(await MatrixRTCMemberships.findOneRemoteByUserId(mrid, userId, { projection: { _id: 1 } }));

/**
 * This server's users a ring is for: those it mentions, and everyone here in a direct message rung as a whole. Only
 * members joined to the room count: a ring names users, and being rung makes them members of the conference.
 */
async function localCalleesOf(
	room: IRoomNativeFederated,
	{ userIds, roomMention }: RtcNotification,
): Promise<{ uid: IUser['_id']; userId: string }[]> {
	const serverName = federationSDK.getConfig('serverName');

	const usernames = userIds.flatMap((userId) => {
		try {
			const [username, , isLocal] = getUsernameServername(userId, serverName);
			return isLocal ? [username] : [];
		} catch {
			return [];
		}
	});

	const options = { projection: { username: 1, federated: 1, federation: 1 } };
	const [mentioned, members] = await Promise.all([
		Users.findByUsernames(usernames, options).toArray(),
		roomMention && room.t === 'd' ? Users.findByIds(room.uids ?? [], options).toArray() : [],
	]);
	const callees = [...new Map([...mentioned, ...members].map((user) => [user._id, user])).values()].filter(
		(user) => !isUserNativeFederated(user) && user.username,
	);
	if (!callees.length) {
		return [];
	}

	const joined = new Set(
		(
			await Subscriptions.findByRoomIdAndUserIds(
				room._id,
				callees.map(({ _id }) => _id),
				{ projection: { 'u._id': 1, 'status': 1 } },
			).toArray()
		)
			.filter(({ status }) => !status)
			.map(({ u }) => u._id),
	);

	return callees.filter(({ _id }) => joined.has(_id)).map(({ _id, username }) => ({ uid: _id, userId: `@${username}:${serverName}` }));
}

/** A ring from another server's member rings this server's users it is for, in the conference of its caller. */
async function ringLocalUsers(room: IRoomNativeFederated, { event, event_id: eventId }: MatrixEvent): Promise<void> {
	const ring = parseRtcNotification(event);
	if (ring?.kind !== 'ring' || ring.slotId !== MATRIXRTC_ROOM_CALL_SLOT_ID || !isNotificationLive(ring, Date.now())) {
		return;
	}

	const callees = await localCalleesOf(room, ring);
	if (!callees.length) {
		return;
	}

	const { mrid } = room.federation;
	const now = new Date();
	// A caller whose membership no longer counts is not in the call they ring for.
	const live = (membership: IMatrixRTCMembership | null) => (membership && membership.expiresAt > now ? membership : null);
	const caller =
		live(await MatrixRTCMemberships.findOneRemoteByEventIdAndUserId(mrid, ring.membershipEventId, event.sender)) ??
		(await MatrixRTCMemberships.findOneLatestLiveRemoteByUserId(mrid, event.sender, now));
	if (!caller) {
		return;
	}

	const callId = caller.callId ?? (await VideoConf.syncFederatedSession(room._id, { mrid, slotId: MATRIXRTC_ROOM_CALL_SLOT_ID }));
	if (!callId) {
		return;
	}

	await MatrixRTCMemberships.setNotificationById(caller._id, { eventId, userIds: callees.map(({ userId }) => userId) });
	await VideoConf.ringFromFederation(
		callId,
		caller.uid,
		callees.map(({ uid }) => uid),
	);
}

/** Only a decline of a ring this server sent, by someone it rang, counts. */
async function recordDecline({ event }: MatrixEvent): Promise<void> {
	const decline = parseRtcDecline(event);
	if (!decline) {
		return;
	}

	const ringer = await MatrixRTCMemberships.findOneByNotificationEventId(decline.notificationEventId);
	if (!ringer?.local || !ringer.callId || !ringer.notification?.userIds.includes(event.sender)) {
		return;
	}

	const decliner = await getOrCreateFederatedUser(event.sender);
	await VideoConf.declineCall(decliner._id, ringer.callId);
}

/** A member of another server whose call an event is about: the membership it relates to has to be the sender's own. */
/** The member's membership a hand or reaction relates to, while it still counts. */
const remoteMembershipAt = async (mrid: string, membershipEventId: string, sender: string): Promise<IMatrixRTCMembership | null> => {
	const membership = await MatrixRTCMemberships.findOneRemoteByEventIdAndUserId(mrid, membershipEventId, sender);
	return membership && membership.expiresAt > new Date() ? membership : null;
};

/** The member's roster entry follows their membership, raised hand included. */
const showOnRoster = async (membership: IMatrixRTCMembership): Promise<void> => {
	if (membership.callId) {
		await VideoConf.setMemberFederation(membership.callId, membership.uid, getVideoConferenceMemberFederation(membership));
	}
};

async function recordRaisedHand(room: IRoomNativeFederated, { event, event_id: eventId }: MatrixEvent): Promise<void> {
	const raise = parseRaisedHand(event);
	const membership = raise && (await remoteMembershipAt(room.federation.mrid, raise.membershipEventId, event.sender));
	if (!membership) {
		return;
	}

	const hand = { eventId, raisedAt: new Date(event.origin_server_ts) };
	await MatrixRTCMemberships.setHandById(membership._id, hand);
	await showOnRoster({ ...membership, hand });
}

/** A redaction lowers a hand only when it redacts the reaction that raised it. */
async function recordLoweredHand(room: IRoomNativeFederated, { event }: MatrixEvent): Promise<void> {
	// Top-level up to room version 10, in the content from version 11.
	const redacts = event.redacts ?? event.content.redacts;
	if (typeof redacts !== 'string') {
		return;
	}

	const membership = await MatrixRTCMemberships.findOneRemoteByHandEventId(room.federation.mrid, redacts);
	if (!membership) {
		return;
	}

	await MatrixRTCMemberships.setHandById(membership._id, null);
	const { hand: _, ...lowered } = membership;
	await showOnRoster(lowered);
}

async function relayReaction(room: IRoomNativeFederated, { event, event_id: eventId }: MatrixEvent): Promise<void> {
	const reaction = parseCallReaction(event);
	if (!reaction || Date.now() - event.origin_server_ts > REACTION_FRESHNESS_MS) {
		return;
	}

	const membership = await remoteMembershipAt(room.federation.mrid, reaction.membershipEventId, event.sender);
	if (membership?.callId) {
		await VideoConf.broadcastFederatedReaction(membership.callId, membership.uid, reaction.emoji, eventId);
	}
}

type RTCEventKind = 'session' | 'ring' | 'decline' | 'hand' | 'lowered-hand' | 'reaction';

const kindOf = async (payload: MatrixEvent): Promise<RTCEventKind | undefined> => {
	const { event } = payload;
	if (!isOwnUser(event.sender)) {
		if (isMembershipEvent(event.type)) {
			return 'session';
		}
		if (RTC_NOTIFICATION_TYPES.has(event.type)) {
			return 'ring';
		}
		if (RTC_DECLINE_TYPES.has(event.type)) {
			return 'decline';
		}
		if (event.type === 'm.reaction' && parseRaisedHand(event)) {
			return 'hand';
		}
		if (event.type === 'm.room.redaction') {
			return 'lowered-hand';
		}
		if (event.type === CALL_REACTION_EVENT_TYPE) {
			return 'reaction';
		}
	}

	return (await isDepartureFromCall(payload)) ? 'session' : undefined;
};

/**
 * What another server says about a room's call, in any form; everything else is ignored. Each room's events are
 * handled in the order they arrive, so a ring finds the membership announced before it.
 */
export function handleMatrixRTCEvent(payload: MatrixEvent): Promise<void> {
	if (!isMatrixRTCEnabled()) {
		return Promise.resolve();
	}

	// The order is the one events arrive in, so their place in the room's queue is taken before anything is read.
	const { event, room_id: mrid } = payload;
	if (isMembershipEvent(event.type) && !isOwnUser(event.sender)) {
		return queueRebuild(mrid, () => handleInRoomOrder(payload));
	}

	return perRoom(mrid, () => handleInRoomOrder(payload));
}

async function handleInRoomOrder(payload: MatrixEvent): Promise<void> {
	const kind = await kindOf(payload);
	if (!kind) {
		return;
	}

	const room = await Rooms.findOneFederatedByMrid(payload.room_id);
	if (!room || !isRoomNativeFederated(room)) {
		return;
	}

	switch (kind) {
		case 'session':
			return rebuildRTCSession(room);
		case 'ring':
			return ringLocalUsers(room, payload);
		case 'decline':
			return recordDecline(payload);
		case 'hand':
			return recordRaisedHand(room, payload);
		case 'lowered-hand':
			return recordLoweredHand(room, payload);
		case 'reaction':
			return relayReaction(room, payload);
	}
}

/** The rooms whose calls this server knows of: remote members on record, or a conference still running. */
const roomsWithCalls = async (): Promise<string[]> => {
	const conferences = await VideoConference.findActiveFederated({ projection: { federation: 1 } }).toArray();

	return [
		...new Set([
			...(await MatrixRTCMemberships.findRemoteRoomIds()),
			...conferences.map(({ federation }) => federation?.mrid).filter((mrid): mrid is string => !!mrid),
		]),
	];
};

/** Catches up on what happened in rooms with calls while this server was not listening. */
/** One room failing does not hold up the others, but fails the catch-up so that it is tried again. */
export async function rebuildRTCSessions(): Promise<void> {
	const failed: string[] = [];
	for (const mrid of await roomsWithCalls()) {
		try {
			const room = await Rooms.findOneFederatedByMrid(mrid);
			if (room && isRoomNativeFederated(room)) {
				await queueRebuild(mrid, () => rebuildRTCSession(room));
			}
		} catch (err) {
			failed.push(mrid);
			logger.error({ msg: 'Failed to rebuild the MatrixRTC session of a room', mrid, err });
		}
	}

	if (failed.length) {
		throw new Error(`Failed to rebuild the MatrixRTC sessions of ${failed.length} room(s)`);
	}
}

const REBUILD_ATTEMPTS = 3;

let rebuildPending = false;

/** Calls came on again while a catch-up was running, which may have read a room before what was missed meanwhile. */
let rebuildRequested = false;

const finishRebuild = (): void => {
	rebuildPending = false;
	if (rebuildRequested) {
		rebuildRequested = false;
		scheduleRTCSessionsRebuild();
	}
};

const attemptRebuild = (attempt: number): void => {
	setTimeout(() => {
		if (!isMatrixRTCEnabled()) {
			rebuildPending = false;
			rebuildRequested = false;
			return;
		}
		rebuildRTCSessions().then(finishRebuild, (err) => {
			logger.error({ msg: 'Failed to rebuild MatrixRTC sessions', attempt, err });
			if (attempt < REBUILD_ATTEMPTS) {
				attemptRebuild(attempt + 1);
				return;
			}
			finishRebuild();
		});
	}, STARTUP_REBUILD_DELAY_MS * attempt);
};

/** Catches up once calls in federated rooms come on, retrying a failed attempt after a longer wait each time. */
export function scheduleRTCSessionsRebuild(): void {
	if (rebuildPending) {
		rebuildRequested = true;
		return;
	}

	rebuildPending = true;
	attemptRebuild(1);
}
