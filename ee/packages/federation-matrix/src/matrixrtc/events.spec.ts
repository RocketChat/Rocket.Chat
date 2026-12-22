import {
	buildCompatMembership,
	buildCompatMembershipLeave,
	buildRtcDecline,
	buildRtcMembership,
	buildRtcMembershipLeave,
	buildRtcNotification,
	compatMembershipStateKey,
	isNotificationLive,
	buildCallReaction,
	parseCallReaction,
	parseCompatMembership,
	parseRaisedHand,
	parseRtcDecline,
	parseRtcMembership,
	parseRtcNotification,
	stickyExpiryOf,
} from './events';

// Fixtures are the JSON examples of docs/features/video-conference-federation/protocol.md, as Element sends them.

const MEMBER_ID = '2f4c3a1e-8d1b-4c39-9b1f-0a7e6c2d5b10';

/** protocol.md §2.2, what js-sdk v45 (Element Call 0.30) sends */
const rtcJoinContent = () => ({
	slot_id: 'm.call#ROOM',
	application: { type: 'm.call', intent: 'm.video' },
	transports: {
		published: [{ type: 'm.livekit', livekit_service_url: 'https://matrix-rtc.example.com/livekit/jwt' }],
		can_subscribe: ['m.livekit'],
	},
	member: { device_id: 'ABCDEFGHIJ', user_id: '@alice:example.com', id: MEMBER_ID, membership: 'join' },
	msc4354_sticky_key: MEMBER_ID,
});

/** protocol.md §2.3 */
const rtcLeaveContent = () => ({
	slot_id: 'm.call#ROOM',
	member: { id: MEMBER_ID, membership: 'leave' },
	msc4354_sticky_key: MEMBER_ID,
});

/** What Element Call 0.26 sends, under `org.matrix.msc4143.rtc.member` */
const previousRtcJoinContent = () => ({
	slot_id: 'm.call#ROOM',
	application: { 'type': 'm.call', 'm.call.intent': 'video' },
	transports: {
		published: [{ type: 'livekit', livekit_service_url: 'https://matrix-rtc.example.com/livekit/jwt' }],
		can_subscribe: ['livekit'],
	},
	member: { device_id: 'ABCDEFGHIJ', user_id: '@alice:example.com', id: MEMBER_ID },
	versions: [],
	msc4354_sticky_key: MEMBER_ID,
});

/** protocol.md §3.2, Main */
const compatJoinContent = () => ({
	'application': 'm.call',
	'call_id': '',
	'scope': 'm.room',
	'device_id': 'ABCDEFGHIJ',
	'membershipID': '@alice:example.com:ABCDEFGHIJ',
	'expires': 14400000,
	'm.call.intent': 'video',
	'focus_active': { type: 'livekit', focus_selection: 'multi_sfu' },
	'foci_preferred': [{ type: 'livekit', livekit_service_url: 'https://matrix-rtc.example.com/livekit/jwt' }],
});

/** protocol.md §6.1 */
const notificationContent = () => ({
	'slot_id': 'm.call#ROOM',
	'm.mentions': { user_ids: [], room: true },
	'notification_type': 'ring',
	'm.relates_to': { rel_type: 'm.reference', event_id: '$own_membership_event_id' },
	'sender_ts': 1791374400000,
	'lifetime': 90000,
	'msc4354_sticky_key': 'm.call#ROOM',
	'm.call.intent': 'video',
});

const ORIGIN_TS = 1791374400000;
const HOUR = 3_600_000;

const pdu = (content: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
	sender: '@alice:example.com',
	origin_server_ts: ORIGIN_TS,
	content,
	...extra,
});

const sticky = (content: Record<string, unknown>, durationMs = HOUR) => pdu(content, { msc4354_sticky: { duration_ms: durationMs } });

describe('compatibility memberships', () => {
	it('reads the member a Main-generation state event announces', () => {
		expect(parseCompatMembership(pdu(compatJoinContent()))).toEqual({
			form: 'compatibility',
			userId: '@alice:example.com',
			deviceId: 'ABCDEFGHIJ',
			memberId: '@alice:example.com:ABCDEFGHIJ',
			slotId: 'm.call#ROOM',
			transport: { type: 'livekit', serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt' },
			callIntent: 'video',
			joinedAt: ORIGIN_TS,
			expiresAt: ORIGIN_TS + 4 * HOUR,
		});
	});

	it('ignores the dead livekit_alias of the Released generation', () => {
		const content = {
			...compatJoinContent(),
			foci_preferred: [
				{ livekit_alias: '!abc:example.com', type: 'livekit', livekit_service_url: 'https://matrix-rtc.example.com/livekit/jwt' },
			],
		};

		expect(parseCompatMembership(pdu(content))?.transport).toEqual({
			type: 'livekit',
			serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt',
		});
	});

	it('counts a refresh from its first announcement, for as long as it grew', () => {
		const membership = parseCompatMembership(pdu({ ...compatJoinContent(), created_ts: ORIGIN_TS - HOUR, expires: 8 * HOUR }));

		expect(membership).toMatchObject({ joinedAt: ORIGIN_TS - HOUR, expiresAt: ORIGIN_TS + 7 * HOUR });
	});

	it('counts a membership no longer than two expiry periods past its event, whatever expiry it claims', () => {
		const membership = parseCompatMembership(pdu({ ...compatJoinContent(), expires: 1e13 }));

		expect(membership).toMatchObject({ joinedAt: ORIGIN_TS, expiresAt: ORIGIN_TS + 8 * HOUR });
	});

	it('counts a membership claiming to start after its event from the event', () => {
		const membership = parseCompatMembership(pdu({ ...compatJoinContent(), created_ts: ORIGIN_TS + 10 * HOUR }));

		expect(membership).toMatchObject({ joinedAt: ORIGIN_TS, expiresAt: ORIGIN_TS + 4 * HOUR });
	});

	it('counts a membership sent from the future from when it arrived', () => {
		const membership = parseCompatMembership(pdu(compatJoinContent(), { origin_server_ts: ORIGIN_TS + 1e12 }), ORIGIN_TS);

		expect(membership).toMatchObject({ joinedAt: ORIGIN_TS, expiresAt: ORIGIN_TS + 4 * HOUR });
	});

	it('defaults the membership id and the expiry the way receivers do', () => {
		const { membershipID: _, expires: __, ...content } = compatJoinContent();

		expect(parseCompatMembership(pdu(content))).toMatchObject({
			memberId: '@alice:example.com:ABCDEFGHIJ',
			expiresAt: ORIGIN_TS + 4 * HOUR,
		});
	});

	it('announces nobody in the leave form', () => {
		expect(parseCompatMembership(pdu(buildCompatMembershipLeave()))).toBeUndefined();
	});

	it('ignores the pre-2024 form', () => {
		expect(parseCompatMembership(pdu({ memberships: [compatJoinContent()] }))).toBeUndefined();
	});

	it.each([
		['a device id that is not a string', { device_id: 42 }],
		['no call id', { call_id: undefined }],
		['no active focus type', { focus_active: {} }],
		['a preferred focus without a type', { foci_preferred: [{ livekit_service_url: 'https://x' }] }],
		['a created_ts that is not a number', { created_ts: 'yesterday' }],
		['capabilities that are not strings', { capabilities: [1] }],
	])('rejects, as js-sdk does, content with %s', (_, override) => {
		expect(parseCompatMembership(pdu({ ...compatJoinContent(), ...override }))).toBeUndefined();
	});

	it('cannot use a member publishing on something other than LiveKit', () => {
		expect(parseCompatMembership(pdu({ ...compatJoinContent(), foci_preferred: [{ type: 'full_mesh' }] }))).toBeUndefined();
	});

	it('names the state key with the underscore prefix except where the room version lets users own their key', () => {
		expect(compatMembershipStateKey('@alice:example.com', 'ABCDEFGHIJ', '10')).toBe('_@alice:example.com_ABCDEFGHIJ_m.call');
		expect(compatMembershipStateKey('@alice:example.com', 'ABCDEFGHIJ', 'org.matrix.msc3757.11')).toBe(
			'@alice:example.com_ABCDEFGHIJ_m.call',
		);
		expect(compatMembershipStateKey('@alice:example.com', 'ABCDEFGHIJ', 'org.matrix.msc3779.10')).toBe(
			'@alice:example.com_ABCDEFGHIJ_m.call',
		);
	});

	it('builds the Main form, with no livekit_alias', () => {
		expect(
			buildCompatMembership({
				userId: '@alice:example.com',
				deviceId: 'ABCDEFGHIJ',
				serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt',
				expires: 14400000,
				callIntent: 'video',
			}),
		).toEqual(compatJoinContent());
	});

	it('builds a refresh that pins created_ts, so the content differs from the join', () => {
		const refresh = buildCompatMembership({
			userId: '@alice:example.com',
			deviceId: 'ABCDEFGHIJ',
			serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt',
			expires: 8 * HOUR,
			createdTs: ORIGIN_TS,
			callIntent: 'video',
		});

		expect(refresh).toEqual({ ...compatJoinContent(), expires: 8 * HOUR, created_ts: ORIGIN_TS });
	});

	it('reads back what it builds', () => {
		const content = buildCompatMembership({
			userId: '@alice:example.com',
			deviceId: 'ABCDEFGHIJ',
			serviceUrl: 'https://rc.example.com/matrixrtc/livekit-jwt',
			expires: 4 * HOUR,
		});

		expect(parseCompatMembership(pdu(content))).toMatchObject({
			deviceId: 'ABCDEFGHIJ',
			slotId: 'm.call#ROOM',
			transport: { type: 'livekit', serviceUrl: 'https://rc.example.com/matrixrtc/livekit-jwt' },
		});
	});
});

describe('sticky memberships', () => {
	const now = ORIGIN_TS + 1000;

	it('reads the member a join announces, sticky for an hour from when it was sent', () => {
		expect(parseRtcMembership(sticky(rtcJoinContent()), { now })).toEqual({
			kind: 'join',
			form: 'matrix_2_0',
			userId: '@alice:example.com',
			deviceId: 'ABCDEFGHIJ',
			memberId: MEMBER_ID,
			slotId: 'm.call#ROOM',
			transport: { type: 'livekit', serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt' },
			callIntent: 'video',
			joinedAt: ORIGIN_TS,
			expiresAt: ORIGIN_TS + HOUR,
		});
	});

	it('reads the federation PDU example, stickiness and all', () => {
		// protocol.md §1.7, the PDU Rocket.Chat itself sends
		const event = {
			content: {
				application: { intent: 'm.video', type: 'm.call' },
				member: { device_id: 'RCDEVICE01', id: MEMBER_ID, membership: 'join', user_id: '@alice:rc.example.com' },
				msc4354_sticky_key: MEMBER_ID,
				slot_id: 'm.call#ROOM',
				transports: {
					can_subscribe: ['m.livekit'],
					published: [{ livekit_service_url: 'https://rc.example.com/_rc/livekit-jwt', type: 'm.livekit' }],
				},
			},
			msc4354_sticky: { duration_ms: 3600000 },
			origin_server_ts: 1791374400000,
			sender: '@alice:rc.example.com',
		};

		expect(parseRtcMembership(event, { now })).toMatchObject({ kind: 'join', deviceId: 'RCDEVICE01', expiresAt: ORIGIN_TS + HOUR });
	});

	it('prefers the expiry the server gives', () => {
		expect(parseRtcMembership(sticky(rtcJoinContent()), { now, expiresAt: now + 5000 })).toMatchObject({ expiresAt: now + 5000 });
	});

	it('starts the stickiness no later than now, whatever the sender clock says', () => {
		const event = { ...sticky(rtcJoinContent()), origin_server_ts: now + HOUR };

		expect(stickyExpiryOf(event, now)).toBe(now + HOUR);
	});

	it('clamps the stickiness to an hour', () => {
		expect(stickyExpiryOf(sticky(rtcJoinContent(), 10 * HOUR), now)).toBe(ORIGIN_TS + HOUR);
	});

	it('accepts the stable sticky field', () => {
		expect(stickyExpiryOf(pdu(rtcJoinContent(), { sticky: { duration_ms: 60_000 } }), now)).toBe(ORIGIN_TS + 60_000);
	});

	it.each([
		['no stickiness', undefined],
		['a zero duration', { duration_ms: 0 }],
		['a negative duration', { duration_ms: -1 }],
		['a duration that is not an integer', { duration_ms: 1.5 }],
	])('does not count an event with %s', (_, stickiness) => {
		expect(parseRtcMembership(pdu(rtcJoinContent(), { msc4354_sticky: stickiness }), { now })).toBeUndefined();
	});

	it('reads the leave form as a leave of that member', () => {
		expect(parseRtcMembership(sticky(rtcLeaveContent()), { now })).toEqual({
			kind: 'leave',
			userId: '@alice:example.com',
			memberId: MEMBER_ID,
		});
	});

	it('reads a leave that gives its reason', () => {
		const content = { ...rtcLeaveContent(), leave_reason: { code: 'm.timeout' } };

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({ kind: 'leave', memberId: MEMBER_ID });
	});

	it('reads the join of Element Call 0.26', () => {
		expect(parseRtcMembership(sticky(previousRtcJoinContent()), { now })).toEqual({
			kind: 'join',
			form: 'matrix_2_0',
			userId: '@alice:example.com',
			deviceId: 'ABCDEFGHIJ',
			memberId: MEMBER_ID,
			slotId: 'm.call#ROOM',
			transport: { type: 'livekit', serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt' },
			callIntent: 'video',
			joinedAt: ORIGIN_TS,
			expiresAt: ORIGIN_TS + HOUR,
		});
	});

	it('reads the leave of Element Call 0.26 as a leave of that member', () => {
		const content = { slot_id: 'm.call#ROOM', msc4354_sticky_key: MEMBER_ID };

		expect(parseRtcMembership(sticky(content), { now })).toEqual({ kind: 'leave', userId: '@alice:example.com', memberId: MEMBER_ID });
	});

	it('reads a join of Element Call 0.26 that lists nothing to subscribe to, as js-sdk did then', () => {
		const content = { ...previousRtcJoinContent(), transports: { published: previousRtcJoinContent().transports.published } };

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({ kind: 'join' });
	});

	it.each([
		['m.audio', 'audio'],
		['m.video', 'video'],
		['audio', 'audio'],
		['video', 'video'],
	])('reads the call intent %s', (intent, callIntent) => {
		const content = { ...rtcJoinContent(), application: { type: 'm.call', intent } };

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({ callIntent });
	});

	it('reads the call intent older clients name m.call.intent', () => {
		const content = { ...rtcJoinContent(), application: { 'type': 'm.call', 'm.call.intent': 'm.audio' } };

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({ callIntent: 'audio' });
	});

	it('prefers the stable call intent', () => {
		const content = { ...rtcJoinContent(), application: { 'type': 'm.call', 'intent': 'm.audio', 'm.call.intent': 'video' } };

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({ callIntent: 'audio' });
	});

	it('reads no call intent it does not know', () => {
		const content = { ...rtcJoinContent(), application: { type: 'm.call', intent: 'm.screenshare' } };

		expect(parseRtcMembership(sticky(content), { now })).not.toHaveProperty('callIntent', expect.anything());
	});

	it('publishes on the first stable LiveKit transport, ahead of a legacy one listed first', () => {
		const content = {
			...rtcJoinContent(),
			transports: {
				published: [
					{ type: 'livekit', livekit_service_url: 'https://legacy.example.com/jwt' },
					{ type: 'm.livekit', livekit_service_url: 'https://stable.example.com/jwt' },
				],
				can_subscribe: ['m.livekit'],
			},
		};

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({
			transport: { type: 'livekit', serviceUrl: 'https://stable.example.com/jwt' },
		});
	});

	it('publishes on a legacy LiveKit transport when it is the only one', () => {
		const content = {
			...rtcJoinContent(),
			transports: { published: [{ type: 'livekit', livekit_service_url: 'https://legacy.example.com/jwt' }], can_subscribe: [] },
		};

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({
			transport: { type: 'livekit', serviceUrl: 'https://legacy.example.com/jwt' },
		});
	});

	it('treats a member claiming to be someone other than the sender as gone', () => {
		const content = { ...rtcJoinContent(), member: { ...rtcJoinContent().member, user_id: '@mallory:example.com' } };

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({ kind: 'leave', memberId: MEMBER_ID });
	});

	const { member } = rtcJoinContent();
	const canSubscribe = ['m.livekit'];

	it.each([
		['a slot of another application', { slot_id: 'm.other#ROOM' }],
		['a slot with two separators', { slot_id: 'm.call#ROOM#2' }],
		['an application type with a separator', { application: { type: 'm.call#x' } }],
		['no membership', { member: { ...member, membership: undefined } }],
		['a membership other than join', { member: { ...member, membership: 'knock' } }],
		['nothing it can subscribe to', { transports: { published: rtcJoinContent().transports.published } }],
		['published transports without a type', { transports: { published: [{ url: 'wss://x' }], can_subscribe: canSubscribe } }],
		['subscribable transports that are not strings', { transports: { published: [], can_subscribe: [1] } }],
		['a member id that is not the sticky key', { member: { ...member, id: 'other' } }],
		['nothing to publish on but a full mesh', { transports: { published: [{ type: 'full_mesh' }], can_subscribe: canSubscribe } }],
		[
			'an SFU named only by its address (MSC4195)',
			{ transports: { published: [{ type: 'm.livekit', url: 'wss://sfu.example.com' }], can_subscribe: canSubscribe } },
		],
	])('treats content with %s as gone, as js-sdk does', (_, override) => {
		expect(parseRtcMembership(sticky({ ...rtcJoinContent(), ...override }), { now })).toMatchObject({ kind: 'leave' });
	});

	it.each([
		['no versions', { versions: undefined }],
		['versions that are not strings', { versions: [1] }],
	])('treats a join of Element Call 0.26 with %s as gone, as js-sdk did then', (_, override) => {
		expect(parseRtcMembership(sticky({ ...previousRtcJoinContent(), ...override }), { now })).toMatchObject({ kind: 'leave' });
	});

	it('cannot place an event whose sticky keys disagree', () => {
		expect(parseRtcMembership(sticky({ ...rtcJoinContent(), sticky_key: 'other' }), { now })).toBeUndefined();
	});

	it('reads the stable sticky key', () => {
		const { msc4354_sticky_key: _, ...content } = rtcJoinContent();

		expect(parseRtcMembership(sticky({ ...content, sticky_key: MEMBER_ID }), { now })).toMatchObject({ kind: 'join', memberId: MEMBER_ID });
	});

	it('builds the join js-sdk sends', () => {
		expect(
			buildRtcMembership({
				userId: '@alice:example.com',
				deviceId: 'ABCDEFGHIJ',
				memberId: MEMBER_ID,
				transport: { type: 'livekit', serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt' },
				callIntent: 'video',
			}),
		).toEqual(rtcJoinContent());
	});

	it('builds a join js-sdk reads back as an audio call', () => {
		const content = buildRtcMembership({
			userId: '@alice:example.com',
			deviceId: 'ABCDEFGHIJ',
			memberId: MEMBER_ID,
			transport: { type: 'livekit', serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt' },
			callIntent: 'audio',
		});

		expect(content.application).toEqual({ type: 'm.call', intent: 'm.audio' });
	});

	it('reads back what it builds', () => {
		const content = buildRtcMembership({
			userId: '@alice:example.com',
			deviceId: 'ABCDEFGHIJ',
			memberId: MEMBER_ID,
			transport: { type: 'livekit', serviceUrl: 'https://rc.example.com/matrixrtc/livekit-jwt' },
			callIntent: 'video',
		});

		expect(parseRtcMembership(sticky(content), { now })).toMatchObject({
			kind: 'join',
			memberId: MEMBER_ID,
			transport: { type: 'livekit', serviceUrl: 'https://rc.example.com/matrixrtc/livekit-jwt' },
			callIntent: 'video',
		});
		expect(parseRtcMembership(sticky(buildRtcMembershipLeave(MEMBER_ID)), { now })).toMatchObject({ kind: 'leave', memberId: MEMBER_ID });
	});

	it('builds a join without a call intent', () => {
		const content = buildRtcMembership({
			userId: '@alice:example.com',
			deviceId: 'ABCDEFGHIJ',
			memberId: MEMBER_ID,
			transport: { type: 'livekit', serviceUrl: 'https://matrix-rtc.example.com/livekit/jwt' },
		});

		expect(content.application).toEqual({ type: 'm.call' });
	});

	it('builds the leave js-sdk sends', () => {
		expect(buildRtcMembershipLeave(MEMBER_ID)).toEqual(rtcLeaveContent());
	});
});

describe('rings', () => {
	it('reads the ring Element sends', () => {
		expect(parseRtcNotification(pdu(notificationContent()))).toEqual({
			kind: 'ring',
			slotId: 'm.call#ROOM',
			userIds: [],
			roomMention: true,
			membershipEventId: '$own_membership_event_id',
			sentAt: 1791374400000,
			lifetime: 90000,
			callIntent: 'video',
		});
	});

	it('trusts the server clock over a sender clock that is off by 15 s or more', () => {
		const event = { ...pdu(notificationContent()), origin_server_ts: ORIGIN_TS + 15_000 };

		expect(parseRtcNotification(event)?.sentAt).toBe(ORIGIN_TS + 15_000);
	});

	it('rings for its lifetime and no longer', () => {
		const ring = parseRtcNotification(pdu(notificationContent()));
		if (!ring) {
			throw new Error('the fixture should parse');
		}

		expect(isNotificationLive(ring, ORIGIN_TS + 90_000)).toBe(true);
		expect(isNotificationLive(ring, ORIGIN_TS + 90_001)).toBe(false);
	});

	it('ignores a ring that relates to nothing, which Element Web would not show either', () => {
		const { 'm.relates_to': _, ...content } = notificationContent();

		expect(parseRtcNotification(pdu(content))).toBeUndefined();
	});

	it.each([0, -1, 1.5, 120_001])('ignores a ring whose lifetime of %d is not one MSC4075 allows', (lifetime) => {
		expect(parseRtcNotification(pdu({ ...notificationContent(), lifetime }))).toBeUndefined();
	});

	it('ignores a withdrawn ring', () => {
		expect(parseRtcNotification(pdu({ msc4354_sticky_key: 'm.call#ROOM' }))).toBeUndefined();
	});

	it('builds a sticky ring that mentions the callee and relates to the caller membership', () => {
		expect(
			buildRtcNotification({
				kind: 'ring',
				userIds: ['@bob:example.org'],
				membershipEventId: '$own_membership_event_id',
				senderTs: 1791374400000,
				callIntent: 'video',
				sticky: true,
			}),
		).toEqual({ ...notificationContent(), 'm.mentions': { user_ids: ['@bob:example.org'] } });
	});

	it('builds a plain ring without a sticky key', () => {
		const { msc4354_sticky_key: _, ...plain } = notificationContent();

		expect(
			buildRtcNotification({
				kind: 'ring',
				userIds: ['@bob:example.org'],
				membershipEventId: '$own_membership_event_id',
				senderTs: 1791374400000,
				callIntent: 'video',
				sticky: false,
			}),
		).toEqual({ ...plain, 'm.mentions': { user_ids: ['@bob:example.org'] } });
	});
});

describe('declines', () => {
	// protocol.md §6.2
	const declineContent = {
		'm.relates_to': { rel_type: 'm.reference', event_id: '$notification_event_id' },
		'msc4354_sticky_key': '$notification_event_id',
	};

	it('reads the ring a decline turns down', () => {
		expect(parseRtcDecline(pdu(declineContent))).toEqual({ notificationEventId: '$notification_event_id' });
	});

	it('ignores a decline that relates to nothing', () => {
		expect(parseRtcDecline(pdu({ 'm.relates_to': { rel_type: 'm.annotation', event_id: '$x' } }))).toBeUndefined();
	});

	it('builds the sticky decline js-sdk sends', () => {
		expect(buildRtcDecline('$notification_event_id', { sticky: true })).toEqual(declineContent);
	});

	it('builds a plain decline without a sticky key', () => {
		expect(buildRtcDecline('$notification_event_id', { sticky: false })).toEqual({
			'm.relates_to': { rel_type: 'm.reference', event_id: '$notification_event_id' },
		});
	});
});

// What Element Call 0.26 sends (its `ReactionsSenderProvider`): a hand is a reaction to the raiser's own membership,
// and a call reaction references it.
describe('raised hands', () => {
	const handEvent = (relation: Record<string, unknown>) => ({
		sender: '@alice:example.com',
		origin_server_ts: 1,
		content: { 'm.relates_to': relation },
	});

	it('reads the hand Element Call raises, on the membership it annotates', () => {
		expect(parseRaisedHand(handEvent({ rel_type: 'm.annotation', event_id: '$member', key: '🖐️' }))).toEqual({
			membershipEventId: '$member',
		});
	});

	it('reads a hand sent without the emoji presentation selector', () => {
		expect(parseRaisedHand(handEvent({ rel_type: 'm.annotation', event_id: '$member', key: '\u{1F590}' }))).toBeDefined();
	});

	it('takes any other reaction for what it is', () => {
		expect(parseRaisedHand(handEvent({ rel_type: 'm.annotation', event_id: '$member', key: '👍' }))).toBeUndefined();
		expect(parseRaisedHand(handEvent({ rel_type: 'm.reference', event_id: '$member', key: '🖐️' }))).toBeUndefined();
	});
});

describe('call reactions', () => {
	it('reads the reaction Element Call sends, and the membership it is from', () => {
		const event = {
			sender: '@alice:example.com',
			origin_server_ts: 1,
			content: { 'm.relates_to': { rel_type: 'm.reference', event_id: '$member' }, 'emoji': '👍', 'name': 'thumbsup' },
		};

		expect(parseCallReaction(event)).toEqual({ membershipEventId: '$member', emoji: '👍' });
	});

	it('ignores one longer than this server would send, which no emoji is', () => {
		const event = {
			sender: '@alice:example.com',
			origin_server_ts: 1,
			content: { 'm.relates_to': { rel_type: 'm.reference', event_id: '$member' }, 'emoji': '👍'.repeat(33) },
		};

		expect(parseCallReaction(event)).toBeUndefined();
	});

	it('ignores one without an emoji, as Element Call does', () => {
		const event = {
			sender: '@alice:example.com',
			origin_server_ts: 1,
			content: { 'm.relates_to': { rel_type: 'm.reference', event_id: '$m' } },
		};

		expect(parseCallReaction(event)).toBeUndefined();
	});

	it('builds what it reads', () => {
		const event = { sender: '@alice:example.com', origin_server_ts: 1, content: buildCallReaction('$member', '🎉') };

		expect(parseCallReaction(event)).toEqual({ membershipEventId: '$member', emoji: '🎉' });
	});
});
