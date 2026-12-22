import { randomInt, randomUUID } from 'node:crypto';

import { VideoConf } from '@rocket.chat/core-services';
import { getVideoConferenceMemberFederation, isUserNativeFederated } from '@rocket.chat/core-typings';
import type {
	IMatrixRTCMembership,
	IUser,
	IVideoConference,
	MatrixRTCMembershipClaim,
	VideoConferenceFederation,
} from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';
import type { EventID, RoomID, UserID } from '@rocket.chat/federation-sdk';
import { Logger } from '@rocket.chat/logger';
import { MatrixRTCMemberships } from '@rocket.chat/models';

import { getMatrixRTCProfile, isMatrixRTCEnabled } from './config';
import { liveKitRoomAliasFor } from './derive';
import {
	CALL_MEMBER_EVENT_TYPE,
	CALL_REACTION_EVENT_TYPE,
	COMPAT_MEMBERSHIP_EXPIRY_MS,
	DECLINE_STICKY_DURATION_MS,
	MEMBERSHIP_STICKY_DURATION_MS,
	NOTIFICATION_STICKY_DURATION_MS,
	RAISED_HAND_REACTION_KEY,
	RTC_DECLINE_EVENT_TYPES,
	RTC_MEMBER_EVENT_TYPE,
	RTC_NOTIFICATION_EVENT_TYPES,
	buildCallReaction,
	buildCompatMembership,
	buildCompatMembershipLeave,
	buildRtcDecline,
	buildRtcMembership,
	buildRtcMembershipLeave,
	buildRtcNotification,
	compatMembershipStateKey,
} from './events';
import type { CallIntent } from './events';
import { localLiveKitIdentityFor } from './identities';
import { getMatrixRTCLiveKitIssuer } from './issuer';
import { createKeyedQueue } from './keyedQueue';

const logger = new Logger('MatrixRTCSession');

/** How long before a membership stops counting it is announced again: many heartbeats, and many sweeps, away. */
export const MEMBERSHIP_REFRESH_HEADROOM_MS = 10 * 60_000;

/**
 * How long an instance's claim to announce a membership, or to announce it again, stands: far longer than announcing
 * takes, so that only a claim whose instance is gone lapses.
 */
export const ANNOUNCEMENT_CLAIM_MS = 30_000;

/** How often, and how many times, a join that found its member being announced elsewhere looks for the result. */
const CLAIM_WAIT_INTERVAL_MS = 250;
const CLAIM_WAIT_ATTEMPTS = 40;

/** Rocket.Chat calls are video calls; a member may still turn the camera off. */
const CALL_INTENT: CallIntent = 'video';

/** The shape of Element's device ids, which some clients display. */
const DEVICE_ID_LENGTH = 10;
const DEVICE_ID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const perMember = createKeyedQueue();

/** A room's version never changes, and the state it is read from is costly to build. */
const roomVersions = new Map<string, string>();

const isDuplicateKeyError = (err: unknown): boolean => (err as { code?: unknown } | null)?.code === 11000;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const generateDeviceId = (): string =>
	Array.from({ length: DEVICE_ID_LENGTH }, () => DEVICE_ID_ALPHABET[randomInt(DEVICE_ID_ALPHABET.length)]).join('');

/** Nothing is announced to other servers while calls in federated rooms are off. */
const assertMatrixRTCEnabled = (): void => {
	if (!isMatrixRTCEnabled()) {
		throw new Error('Calls in federated rooms are disabled');
	}
};

const sessionOf = (call: IVideoConference): VideoConferenceFederation => {
	if (!call.federation) {
		throw new Error(`Conference ${call._id} is not in a federated room`);
	}

	return call.federation;
};

/** A user of this server, or the federated user standing for a member of another. */
const matrixUserIdOf = (user: IUser): string =>
	isUserNativeFederated(user) ? user.federation.mui : `@${user.username}:${federationSDK.getConfig('serverName')}`;

const roomVersionOf = async (mrid: string): Promise<string> => {
	const known = roomVersions.get(mrid);
	if (known) {
		return known;
	}

	const { version } = await federationSDK.getLatestRoomState2(mrid);
	roomVersions.set(mrid, version);

	return version;
};

/** When an event was sent by the clock receivers read it with, which is what a refresh pins `created_ts` to. */
const originServerTsOf = async (eventId: EventID): Promise<number | undefined> =>
	(await federationSDK.getEventById(eventId))?.event.origin_server_ts;

const sendCompatMembership = async ({
	mrid,
	userId,
	deviceId,
	stateKey,
	serviceUrl,
	expires,
	createdTs,
}: {
	mrid: string;
	userId: string;
	deviceId: string;
	stateKey: string;
	serviceUrl: string;
	expires: number;
	createdTs?: number;
}): Promise<EventID> => {
	const content = buildCompatMembership({ userId, deviceId, serviceUrl, expires, createdTs, callIntent: CALL_INTENT });
	const { eventId } = await federationSDK.sendStateEvent(mrid as RoomID, CALL_MEMBER_EVENT_TYPE, stateKey, content, userId as UserID);

	return eventId;
};

/** Sticky for the hour js-sdk keeps a membership: it stops counting then unless announced again. */
const sendRtcMembership = async (
	mrid: string,
	membership: Pick<IMatrixRTCMembership, 'userId' | 'deviceId' | 'memberId' | 'transport'>,
	now: Date,
): Promise<Required<Pick<IMatrixRTCMembership, 'eventId' | 'expiresAt'>> & { sentAt: Date }> => {
	const { userId } = membership;
	const content = buildRtcMembership({ ...membership, callIntent: CALL_INTENT });
	const { eventId } = await federationSDK.sendStickyEvent(
		mrid as RoomID,
		RTC_MEMBER_EVENT_TYPE,
		content,
		userId as UserID,
		MEMBERSHIP_STICKY_DURATION_MS,
	);
	const sentAt = new Date((await originServerTsOf(eventId)) ?? now.getTime());

	return { eventId, sentAt, expiresAt: new Date(sentAt.getTime() + MEMBERSHIP_STICKY_DURATION_MS) };
};

type Announcement = Required<Pick<IMatrixRTCMembership, 'eventId' | 'joinedAt' | 'expiresAt'>>;

/** Sends a claimed membership in the form it was claimed in. */
async function sendClaimedMembership(claim: IMatrixRTCMembership, now: Date): Promise<Announcement> {
	const { _id, mode, mrid, userId, deviceId, stateKey, transport } = claim;

	if (mode === 'matrix_2_0') {
		const { eventId, sentAt, expiresAt } = await sendRtcMembership(mrid, claim, now);
		return { eventId, joinedAt: sentAt, expiresAt };
	}

	if (!stateKey) {
		throw new Error(`Membership ${_id} lacks what its compatibility announcement needs`);
	}

	const eventId = await sendCompatMembership({
		mrid,
		userId,
		deviceId,
		stateKey,
		serviceUrl: transport.serviceUrl,
		expires: COMPAT_MEMBERSHIP_EXPIRY_MS,
	});
	const joinedAt = new Date((await originServerTsOf(eventId)) ?? now.getTime());

	return { eventId, joinedAt, expiresAt: new Date(joinedAt.getTime() + COMPAT_MEMBERSHIP_EXPIRY_MS) };
}

/**
 * Claims the membership a join is about to announce, in the configured profile: a new device, a new member id, and
 * this server's SFU. None when another one of the member's stands, announced or being announced by another join.
 */
async function claimMembership(call: IVideoConference, user: IUser, now: Date): Promise<IMatrixRTCMembership | null> {
	const { mrid, slotId } = sessionOf(call);

	const ownTransport = getMatrixRTCLiveKitIssuer()?.getOwnTransport();
	if (!ownTransport) {
		throw new Error('Federated calls are unavailable: LiveKit is not configured on this server');
	}

	const userId = matrixUserIdOf(user);
	const deviceId = generateDeviceId();
	const form: Pick<MatrixRTCMembershipClaim, 'mode' | 'memberId' | 'stateKey'> =
		getMatrixRTCProfile() === 'compatibility'
			? {
					mode: 'compatibility',
					// The member id the OpenID `/get_token` path reads from a compatibility membership is its `membershipID`.
					memberId: `${userId}:${deviceId}`,
					stateKey: compatMembershipStateKey(userId, deviceId, await roomVersionOf(mrid)),
				}
			: { mode: 'matrix_2_0', memberId: randomUUID() };

	const claim: MatrixRTCMembershipClaim = {
		rid: call.rid,
		mrid,
		slotId,
		callId: call._id,
		userId,
		uid: user._id,
		local: true,
		deviceId,
		...form,
		transport: { type: 'livekit', serviceUrl: ownTransport.serviceUrl },
		serverName: federationSDK.getConfig('serverName'),
		livekitIdentity: localLiveKitIdentityFor({ userId, deviceId }),
		callIntent: CALL_INTENT,
		pending: true,
		joinedAt: now,
		expiresAt: new Date(now.getTime() + ANNOUNCEMENT_CLAIM_MS),
	};

	try {
		return await MatrixRTCMemberships.claimLocal(claim, now);
	} catch (err) {
		if (isDuplicateKeyError(err)) {
			return null;
		}
		throw err;
	}
}

/**
 * Announces a claimed membership. One that failed to go out gives up its claim, so the next join need not wait for
 * it; one whose claim was withdrawn meanwhile, by a leave, is taken back.
 */
async function announceClaimed(claim: IMatrixRTCMembership, now: Date): Promise<IMatrixRTCMembership> {
	const { _id, deviceId } = claim;

	let announcement: Announcement;
	try {
		announcement = await sendClaimedMembership(claim, now);
	} catch (err) {
		await MatrixRTCMemberships.removeClaimById(_id, deviceId).catch((removeErr) =>
			logger.error({ msg: 'Failed to give up the claim of a membership that was not announced', membershipId: _id, err: removeErr }),
		);
		throw err;
	}

	if (!(await MatrixRTCMemberships.setAnnouncedById(_id, deviceId, announcement))) {
		await announceLeave({ ...claim, ...announcement }, now);
		throw new Error(
			`User ${claim.uid}'s claim on conference ${claim.callId} was withdrawn while it was being announced: they left, or the claim lapsed`,
		);
	}

	const { pending: _, ...membership } = claim;
	return { ...membership, ...announcement };
}

/**
 * Announces the membership again before it stops counting. A sticky one is sent again as it was; a compatibility one
 * must differ, since identical state would be a no-op, so it keeps its `created_ts` and grows its `expires`.
 */
async function refreshMembership(membership: IMatrixRTCMembership, now: Date): Promise<IMatrixRTCMembership> {
	const { _id, mode, mrid, userId, deviceId, stateKey, transport, joinedAt } = membership;

	let announcement: Required<Pick<IMatrixRTCMembership, 'eventId' | 'expiresAt'>>;
	if (mode === 'matrix_2_0') {
		const { eventId, expiresAt } = await sendRtcMembership(mrid, membership, now);
		announcement = { eventId, expiresAt };
	} else {
		if (!stateKey) {
			throw new Error(`Membership ${_id} lacks what its compatibility announcement needs`);
		}

		const expires = membership.expiresAt.getTime() - joinedAt.getTime() + COMPAT_MEMBERSHIP_EXPIRY_MS;
		const eventId = await sendCompatMembership({
			mrid,
			userId,
			deviceId,
			stateKey,
			serviceUrl: transport.serviceUrl,
			expires,
			createdTs: joinedAt.getTime(),
		});
		announcement = { eventId, expiresAt: new Date(joinedAt.getTime() + expires) };
	}

	const refreshed = { ...membership, ...announcement };
	if (!(await MatrixRTCMemberships.updateAnnouncementById(_id, deviceId, announcement))) {
		await announceLeave(refreshed, now);
		throw new Error(`Membership ${_id} was withdrawn while it was being announced again`);
	}

	return refreshed;
}

const redactQuietly = async (mrid: string, eventId: string, msg: string): Promise<void> => {
	try {
		await federationSDK.redactMessage(mrid, eventId);
	} catch (err) {
		logger.warn({ msg, eventId, err });
	}
};

/** The reaction that raises a member's hand on the membership other servers know them by, which lowering it redacts. */
async function sendRaisedHand(
	{ _id, mrid, userId, eventId }: IMatrixRTCMembership,
	raisedAt: Date,
): Promise<{ eventId: string; raisedAt: Date }> {
	if (!eventId) {
		throw new Error(`Membership ${_id} has no announcement for a hand to be raised on`);
	}

	return { eventId: await federationSDK.sendReaction(mrid, eventId, RAISED_HAND_REACTION_KEY, userId), raisedAt };
}

/** Raises a member's hand, unless it was raised meanwhile or the membership announced again: then it stays as it is. */
async function raiseHandOn(membership: IMatrixRTCMembership & { eventId: string }, raisedAt: Date): Promise<void> {
	const hand = await sendRaisedHand(membership, raisedAt);

	if (!(await MatrixRTCMemberships.raiseHandById(membership._id, membership.eventId, hand))) {
		await redactQuietly(membership.mrid, hand.eventId, 'Failed to take back a hand raised twice');
	}
}

/** Lowers the hand the member raised, which another lowering may have done already. */
async function lowerHandOf({ _id, mrid, hand }: IMatrixRTCMembership): Promise<void> {
	if (!hand) {
		return;
	}

	await federationSDK.redactMessage(mrid, hand.eventId);
	await MatrixRTCMemberships.lowerHandById(_id, hand.eventId);
}

/**
 * A raised hand reacts to the event that announced the membership, and readers only count it while that event is the
 * member's current one: a refresh replaces it, so the hand is raised again on the new one, unless it was lowered
 * meanwhile.
 */
async function moveHand(previous: IMatrixRTCMembership, refreshed: IMatrixRTCMembership): Promise<IMatrixRTCMembership> {
	if (!previous.hand || previous.eventId === refreshed.eventId) {
		return refreshed;
	}

	const hand = await sendRaisedHand(refreshed, previous.hand.raisedAt);
	const moved = await MatrixRTCMemberships.moveHandById(refreshed._id, previous.hand.eventId, hand);
	if (!moved) {
		await redactQuietly(refreshed.mrid, hand.eventId, 'Failed to take back a hand lowered while it was being moved');
	}
	await redactQuietly(previous.mrid, previous.hand.eventId, 'Failed to redact the hand a refreshed membership replaced');

	const { hand: _, ...lowered } = refreshed;
	return moved ? { ...lowered, hand } : lowered;
}

/**
 * Keeps a membership counting: a failed refresh leaves the one that still counts, and the next renewal tries again.
 * Only one instance at a time refreshes a membership; the others keep the one they read, which still counts.
 */
async function refreshIfDue(membership: IMatrixRTCMembership, now: Date): Promise<IMatrixRTCMembership> {
	if (membership.expiresAt.getTime() - now.getTime() > MEMBERSHIP_REFRESH_HEADROOM_MS) {
		return membership;
	}

	const until = new Date(now.getTime() + ANNOUNCEMENT_CLAIM_MS);
	if (!membership.eventId || !(await MatrixRTCMemberships.claimRefreshById(membership._id, membership.eventId, until, now))) {
		return membership;
	}

	let refreshed: IMatrixRTCMembership;
	try {
		refreshed = await refreshMembership(membership, now);
	} catch (err) {
		logger.error({ msg: 'Failed to refresh a MatrixRTC membership', membershipId: membership._id, callId: membership.callId, err });
		return membership;
	}

	try {
		return await moveHand(membership, refreshed);
	} catch (err) {
		// Readers stop counting a hand on a superseded announcement: it is lowered, and can be raised again.
		logger.warn({ msg: 'Failed to raise a hand again on a refreshed membership', membershipId: membership._id, err });
		if (membership.hand) {
			await MatrixRTCMemberships.lowerHandById(refreshed._id, membership.hand.eventId);
		}
		const { hand: _, ...lowered } = refreshed;
		return lowered;
	}
}

/**
 * A sticky membership that ran out has already stopped counting, so there is nothing left to supersede; one announced
 * before calls in federated rooms were turned off runs out on its own.
 */
async function announceLeave({ _id, mode, mrid, userId, stateKey, memberId, expiresAt }: IMatrixRTCMembership, now: Date): Promise<void> {
	try {
		if (mode === 'matrix_2_0') {
			if (expiresAt > now && isMatrixRTCEnabled()) {
				await federationSDK.sendStickyEvent(
					mrid as RoomID,
					RTC_MEMBER_EVENT_TYPE,
					buildRtcMembershipLeave(memberId),
					userId as UserID,
					MEMBERSHIP_STICKY_DURATION_MS,
				);
			}
			return;
		}

		if (stateKey) {
			await federationSDK.sendStateEvent(mrid as RoomID, CALL_MEMBER_EVENT_TYPE, stateKey, buildCompatMembershipLeave(), userId as UserID);
		}
	} catch (err) {
		logger.error({ msg: 'Failed to announce that a member left a MatrixRTC session', membershipId: _id, err });
	}
}

const memberKey = (callId: IVideoConference['_id'], uid: IUser['_id']): string => `${callId}:${uid}`;

/**
 * The member's membership: the one that stands, kept counting, or one this join announces. Whichever join, on any
 * instance, claims it first announces it, and the others wait for its announcement.
 */
async function joinOrConfirm(call: IVideoConference, user: IUser): Promise<IMatrixRTCMembership> {
	for (let attempt = 0; ; attempt++) {
		const now = new Date();
		const existing = await MatrixRTCMemberships.findOneActiveLocal(call._id, user._id, now);
		if (existing) {
			return refreshIfDue(existing, now);
		}

		const claim = await claimMembership(call, user, now);
		if (claim) {
			return announceClaimed(claim, now);
		}

		if (attempt >= CLAIM_WAIT_ATTEMPTS) {
			throw new Error(
				`User ${user._id}'s membership in conference ${call._id} is being announced elsewhere, and was not announced in time`,
			);
		}
		await sleep(CLAIM_WAIT_INTERVAL_MS);
	}
}

/**
 * Announces in the room that one of this server's users is in a federated conference, or confirms the announcement
 * still stands, and returns the membership. Safe to repeat on every join and every token request: it is also what
 * announces the membership again before it would stop counting. The member's roster entry follows the membership.
 * Refused while calls in federated rooms are off.
 */
export async function joinRTCSession(call: IVideoConference, user: IUser): Promise<IMatrixRTCMembership> {
	assertMatrixRTCEnabled();
	sessionOf(call);

	const membership = await perMember(memberKey(call._id, user._id), () => joinOrConfirm(call, user));

	await VideoConf.setMemberFederation(call._id, user._id, getVideoConferenceMemberFederation(membership));

	return membership;
}

/**
 * Withdraws one device's membership: a claim is taken away from the join announcing it, which takes its announcement
 * back; an announced membership keeps counting until its leave is out, so nothing that asks for it meanwhile announces
 * the member again.
 */
async function withdrawMembership(membership: IMatrixRTCMembership, now: Date): Promise<void> {
	const { _id, deviceId } = membership;

	if (membership.pending && (await MatrixRTCMemberships.removeClaimById(_id, deviceId))) {
		return;
	}

	if (!(await MatrixRTCMemberships.markLeavingById(_id, deviceId, new Date(now.getTime() + ANNOUNCEMENT_CLAIM_MS), now))) {
		return;
	}

	await announceLeave(membership, now);
	await MatrixRTCMemberships.removeByIdAndDeviceId(_id, deviceId);
}

/**
 * Announces in the room that one of this server's users left a federated conference, for every device this server
 * announced for them there, and withdraws a join still announcing them. A leave that fails to go out is logged, never
 * thrown: the membership runs out anyway. Two leaves at once, on any instances, announce each device's once.
 */
export async function leaveRTCSession(call: IVideoConference, uid: IUser['_id']): Promise<void> {
	await perMember(memberKey(call._id, uid), async () => {
		const now = new Date();
		const memberships = await MatrixRTCMemberships.findLocalByCallIdAndUid(call._id, uid).toArray();

		await Promise.all(memberships.map((membership) => withdrawMembership(membership, now)));
	});
}

/**
 * Rings, or tells about the call, the members of other servers through the room, mentioning each of them. The ring
 * relates to the caller's own membership, so the caller must be announced first, and goes out in that membership's
 * form: sticky beside a sticky membership, a plain event beside room state. Refused while calls in federated rooms are
 * off.
 */
export async function notifyRTCSession(
	call: IVideoConference,
	caller: IUser,
	targets: IUser[],
	kind: 'ring' | 'notification',
): Promise<void> {
	assertMatrixRTCEnabled();
	const { mrid } = sessionOf(call);

	const membership = await MatrixRTCMemberships.findOneActiveLocal(call._id, caller._id);
	if (!membership?.eventId) {
		throw new Error(`User ${caller._id} has no membership in conference ${call._id} for a ring to relate to`);
	}

	const userIds = targets.map(matrixUserIdOf);
	const content = buildRtcNotification({
		kind,
		userIds,
		membershipEventId: membership.eventId,
		senderTs: Date.now(),
		callIntent: membership.callIntent,
		sticky: membership.mode === 'matrix_2_0',
	});

	const { eventId } =
		membership.mode === 'matrix_2_0'
			? await federationSDK.sendStickyEvent(
					mrid as RoomID,
					RTC_NOTIFICATION_EVENT_TYPES[0],
					content,
					membership.userId as UserID,
					NOTIFICATION_STICKY_DURATION_MS,
				)
			: await federationSDK.sendCustomEvent(mrid, RTC_NOTIFICATION_EVENT_TYPES[0], content, membership.userId);

	await MatrixRTCMemberships.setNotificationById(membership._id, { eventId, userIds });
}

/**
 * Turns down, for one of this server's users, the ring another server rang them with in a conference, if any, in the
 * form this server announces in. Rings are not heard while calls in federated rooms are off, so there is none to turn
 * down then.
 */
export async function declineRTCSession(call: IVideoConference, user: IUser): Promise<void> {
	if (!isMatrixRTCEnabled()) {
		return;
	}

	const { mrid } = sessionOf(call);
	const userId = matrixUserIdOf(user);

	const ringer = await MatrixRTCMemberships.findOneRemoteRinging(call._id, userId);
	if (!ringer?.notification) {
		return;
	}

	const sticky = getMatrixRTCProfile() === 'matrix_2_0';
	const content = buildRtcDecline(ringer.notification.eventId, { sticky });
	if (sticky) {
		await federationSDK.sendStickyEvent(mrid as RoomID, RTC_DECLINE_EVENT_TYPES[0], content, userId as UserID, DECLINE_STICKY_DURATION_MS);
		return;
	}

	await federationSDK.sendCustomEvent(mrid, RTC_DECLINE_EVENT_TYPES[0], content, userId);
}

/** This server's user's membership in a federated conference, which their hand and reactions relate to. */
async function announcedMembershipOf(call: IVideoConference, user: IUser): Promise<IMatrixRTCMembership & { eventId: string }> {
	const membership = await MatrixRTCMemberships.findOneActiveLocal(call._id, user._id);
	if (!membership?.eventId) {
		throw new Error(`User ${user._id} has no membership in conference ${call._id} to relate to`);
	}

	return membership as IMatrixRTCMembership & { eventId: string };
}

/**
 * Raises or lowers, for the members of other servers, the hand of one of this server's users. Serialized with the
 * member's join and refreshes, which may replace the event the hand relates to.
 */
export async function sendRTCHand(call: IVideoConference, user: IUser, raised: boolean): Promise<void> {
	sessionOf(call);

	await perMember(memberKey(call._id, user._id), async () => {
		// Lowering stays possible while calls are off: it takes back a hand the other servers would otherwise keep seeing.
		if (raised) {
			assertMatrixRTCEnabled();
		}

		const membership = await announcedMembershipOf(call, user);
		if (raised === Boolean(membership.hand)) {
			return;
		}

		await (raised ? raiseHandOn(membership, new Date()) : lowerHandOf(membership));
	});
}

/** Shows the members of other servers a reaction of one of this server's users, over their membership. */
export async function sendRTCReaction(call: IVideoConference, user: IUser, emoji: string): Promise<void> {
	assertMatrixRTCEnabled();
	const { mrid } = sessionOf(call);
	const membership = await announcedMembershipOf(call, user);

	await federationSDK.sendCustomEvent(mrid, CALL_REACTION_EVENT_TYPE, buildCallReaction(membership.eventId, emoji), membership.userId);
}

/** Closes the SFU room a session's calls use here, so nothing minted for a call that ended reaches the next one. */
export async function closeRTCMediaRoom({ mrid, slotId }: VideoConferenceFederation): Promise<void> {
	await getMatrixRTCLiveKitIssuer()?.closeRoom(liveKitRoomAliasFor(mrid, slotId));
}
