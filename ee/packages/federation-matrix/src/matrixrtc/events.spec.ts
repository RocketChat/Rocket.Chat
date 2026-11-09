import {
	buildCompatMembership,
	buildCompatMembershipLeave,
	buildRtcDecline,
	buildRtcNotification,
	compatMembershipStateKey,
	isNotificationLive,
	buildCallReaction,
	parseCallReaction,
	parseCompatMembership,
	parseRaisedHand,
	parseRtcDecline,
	parseRtcNotification,
} from './events.js';

// Fixtures are the JSON examples of docs/features/video-conference-federation/protocol.md, as Element sends them.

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

describe('compatibility memberships', () => {
	it('reads the member a Main-generation state event announces', () => {
		expect(parseCompatMembership(pdu(compatJoinContent()))).toEqual({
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

describe('rings', () => {
	it('reads the ring Element sends, sticky as it is', () => {
		expect(parseRtcNotification(pdu({ ...notificationContent(), msc4354_sticky_key: 'm.call#ROOM' }))).toEqual({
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

	it('builds a ring that mentions the callee and relates to the caller membership', () => {
		expect(
			buildRtcNotification({
				kind: 'ring',
				userIds: ['@bob:example.org'],
				membershipEventId: '$own_membership_event_id',
				senderTs: 1791374400000,
				callIntent: 'video',
			}),
		).toEqual({ ...notificationContent(), 'm.mentions': { user_ids: ['@bob:example.org'] } });
	});
});

describe('declines', () => {
	// protocol.md §6.2
	const declineContent = {
		'm.relates_to': { rel_type: 'm.reference', event_id: '$notification_event_id' },
	};

	it('reads the ring a decline turns down, sticky as Element sends it', () => {
		expect(parseRtcDecline(pdu({ ...declineContent, msc4354_sticky_key: '$notification_event_id' }))).toEqual({
			notificationEventId: '$notification_event_id',
		});
	});

	it('ignores a decline that relates to nothing', () => {
		expect(parseRtcDecline(pdu({ 'm.relates_to': { rel_type: 'm.annotation', event_id: '$x' } }))).toBeUndefined();
	});

	it('builds the decline js-sdk sends', () => {
		expect(buildRtcDecline('$notification_event_id')).toEqual(declineContent);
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
