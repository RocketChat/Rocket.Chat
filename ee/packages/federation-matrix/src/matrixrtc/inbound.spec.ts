import { VideoConf } from '@rocket.chat/core-services';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { MatrixRTCMemberships, Rooms, Subscriptions, Users } from '@rocket.chat/models';

import { getOrCreateFederatedUser } from '../helpers/getOrCreateFederatedUser';
import { configureMatrixRTC } from './config';
import { handleMatrixRTCEvent } from './inbound';

jest.mock('@rocket.chat/core-services', () => ({
	VideoConf: {
		syncFederatedSession: jest.fn(),
		ringFromFederation: jest.fn(),
		declineCall: jest.fn(),
		setMemberFederation: jest.fn(),
		broadcastFederatedReaction: jest.fn(),
	},
}));

jest.mock('@rocket.chat/models', () => ({
	MatrixRTCMemberships: {
		findRemoteByRoom: jest.fn(),
		findOneRemoteByUserId: jest.fn(),
		findOneLatestLiveRemoteByUserId: jest.fn(),
		findOneRemoteByEventIdAndUserId: jest.fn(),
		upsertRemote: jest.fn(),
		removeByIds: jest.fn(),
		setNotificationById: jest.fn(),
		findOneByNotificationEventId: jest.fn(),
		setHandById: jest.fn(),
		findOneRemoteByHandEventId: jest.fn(),
	},
	Rooms: { findOneFederatedByMrid: jest.fn() },
	Subscriptions: { findByRoomIdAndUserIds: jest.fn() },
	Users: { findByUsernames: jest.fn(), findByIds: jest.fn() },
	VideoConference: { findActiveFederated: jest.fn() },
}));

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: {
		getConfig: jest.fn(),
		getLatestRoomState: jest.fn(),
		getActiveStickyEvents: jest.fn(),
	},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: jest.fn().mockImplementation(() => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() })),
}));

jest.mock('../helpers/getOrCreateFederatedUser', () => ({
	getOrCreateFederatedUser: jest.fn(),
}));

const sdk = jest.mocked(federationSDK);
const memberships = jest.mocked(MatrixRTCMemberships);
const rooms = jest.mocked(Rooms);
const syncFederatedSession = jest.mocked(VideoConf.syncFederatedSession);

/** The members of other servers the room was last read to announce. */
const announcedMemberships = () => syncFederatedSession.mock.calls.at(-1)?.[2]?.memberships;

const NOW = 1_791_374_400_000;
const HOUR = 3_600_000;
const MRID = '!abc:remote.example.org';
const SERVICE_URL = 'https://remote.example.org/livekit/jwt';

const room = { _id: 'room1', federated: true, federation: { version: 1, mrid: MRID, origin: 'remote.example.org' } };

const pdu = (event: Record<string, unknown>) => ({
	type: event.type,
	stateKey: event.state_key,
	eventId: event.event_id,
	event,
});

const joined = (userId: string) =>
	pdu({ type: 'm.room.member', state_key: userId, sender: userId, content: { membership: 'join' }, event_id: `$join_${userId}` });

const compatMember = (userId: string, deviceId: string, content: Record<string, unknown> = {}) =>
	pdu({
		type: 'org.matrix.msc3401.call.member',
		state_key: `_${userId}_${deviceId}_m.call`,
		sender: userId,
		origin_server_ts: NOW - 1000,
		event_id: `$member_${deviceId}`,
		content: {
			'application': 'm.call',
			'call_id': '',
			'scope': 'm.room',
			'device_id': deviceId,
			'membershipID': `${userId}:${deviceId}`,
			'expires': 4 * HOUR,
			'm.call.intent': 'video',
			'focus_active': { type: 'livekit', focus_selection: 'multi_sfu' },
			'foci_preferred': [{ type: 'livekit', livekit_service_url: SERVICE_URL }],
			...content,
		},
	});

const stateOf = (...events: ReturnType<typeof pdu>[]) => new Map(events.map((event) => [`${event.type}:${event.stateKey}`, event]));

const stickyMember = ({
	userId = '@bob:remote.example.org',
	memberId = 'member-1',
	type = 'm.rtc.member',
	eventId,
	expiresAt,
	content,
}: {
	userId?: string;
	memberId?: string;
	type?: string;
	eventId: string;
	expiresAt: number;
	content?: Record<string, unknown>;
}) => ({
	event_id: eventId,
	expiresAt,
	event: {
		type,
		sender: userId,
		room_id: MRID,
		origin_server_ts: NOW - 1000,
		msc4354_sticky: { duration_ms: HOUR },
		content: content ?? {
			slot_id: 'm.call#ROOM',
			application: { type: 'm.call', intent: 'm.video' },
			transports: { published: [{ type: 'm.livekit', livekit_service_url: SERVICE_URL }], can_subscribe: ['m.livekit'] },
			member: { user_id: userId, device_id: 'DEVICEB', id: memberId, membership: 'join' },
			msc4354_sticky_key: memberId,
		},
	},
});

const stickyLeave = (memberId = 'member-1') => ({
	slot_id: 'm.call#ROOM',
	member: { id: memberId, membership: 'leave' },
	msc4354_sticky_key: memberId,
});

const event = (overrides: Record<string, unknown> = {}) =>
	({
		event_id: '$event',
		room_id: MRID,
		event: {
			type: 'org.matrix.msc3401.call.member',
			room_id: MRID,
			sender: '@bob:remote.example.org',
			state_key: '_@bob:remote.example.org_DEVICEB_m.call',
			content: {},
			...overrides,
		},
	}) as any;

const cursorOf = <T>(items: T[]) => ({ toArray: jest.fn().mockResolvedValue(items) }) as any;

describe('handleMatrixRTCEvent', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.getLatestRoomState.mockResolvedValue(stateOf() as any);
		sdk.getActiveStickyEvents.mockResolvedValue([]);
		rooms.findOneFederatedByMrid.mockResolvedValue(room as any);
		memberships.findRemoteByRoom.mockReturnValue(cursorOf([]));
		jest
			.mocked(getOrCreateFederatedUser)
			.mockImplementation(async (userId: string) => ({ _id: `uid-of-${userId}`, username: userId }) as any);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('records the member another server announces, with every identity it may publish as, and lets the conference follow', async () => {
		sdk.getLatestRoomState.mockResolvedValue(
			stateOf(joined('@bob:remote.example.org'), compatMember('@bob:remote.example.org', 'DEVICEB')) as any,
		);

		await handleMatrixRTCEvent(event());

		expect(announcedMemberships()).toEqual([
			{
				rid: 'room1',
				mrid: MRID,
				slotId: 'm.call#ROOM',
				mode: 'compatibility',
				userId: '@bob:remote.example.org',
				uid: 'uid-of-@bob:remote.example.org',
				deviceId: 'DEVICEB',
				memberId: '@bob:remote.example.org:DEVICEB',
				stateKey: '_@bob:remote.example.org_DEVICEB_m.call',
				eventId: '$member_DEVICEB',
				transport: { type: 'livekit', serviceUrl: SERVICE_URL },
				serverName: 'remote.example.org',
				livekitIdentity: '@bob:remote.example.org:DEVICEB',
				livekitIdentityAliases: [],
				callIntent: 'video',
				joinedAt: new Date(NOW - 1000),
				expiresAt: new Date(NOW - 1000 + 4 * HOUR),
			},
		]);
		expect(syncFederatedSession).toHaveBeenCalledWith('room1', { mrid: MRID, slotId: 'm.call#ROOM' }, expect.anything());
		// Recorded by the conference in its own turn, not here.
		expect(memberships.upsertRemote).not.toHaveBeenCalled();
	});

	it('forgets the members the room no longer announces, whatever event brought the news', async () => {
		memberships.findRemoteByRoom.mockReturnValue(
			cursorOf([
				{ _id: 'gone', mode: 'compatibility', userId: '@bob:remote.example.org', stateKey: '_@bob:remote.example.org_DEVICEB_m.call' },
				{ _id: 'gone-sticky', mode: 'matrix_2_0', userId: '@carol:remote.example.org', memberId: 'member-9' },
			]),
		);

		await handleMatrixRTCEvent(event({ content: {} }));

		expect(syncFederatedSession).toHaveBeenCalledTimes(1);
		expect(syncFederatedSession.mock.calls[0][2]).toEqual({ memberships: [], goneIds: ['gone', 'gone-sticky'] });
		expect(memberships.removeByIds).not.toHaveBeenCalled();
	});

	it.each([
		['whose membership expired', compatMember('@bob:remote.example.org', 'DEVICEB', { expires: 500 }), true],
		['who is not joined to the room', compatMember('@bob:remote.example.org', 'DEVICEB'), false],
		['in another slot', compatMember('@bob:remote.example.org', 'DEVICEB', { call_id: 'other' }), true],
	])('does not count a member %s', async (_, member, isJoined) => {
		sdk.getLatestRoomState.mockResolvedValue(stateOf(member, ...(isJoined ? [joined('@bob:remote.example.org')] : [])) as any);

		await handleMatrixRTCEvent(event());

		expect(announcedMemberships()).toEqual([]);
	});

	it('leaves this server own announcements to this server', async () => {
		sdk.getLatestRoomState.mockResolvedValue(
			stateOf(joined('@alice:rc.example.com'), compatMember('@alice:rc.example.com', 'DEVICEA'), joined('@bob:remote.example.org')) as any,
		);

		await handleMatrixRTCEvent(event());

		expect(announcedMemberships()).toEqual([]);
	});

	it('ignores events this server sent', async () => {
		await handleMatrixRTCEvent(event({ sender: '@alice:rc.example.com' }));

		expect(sdk.getLatestRoomState).not.toHaveBeenCalled();
		expect(syncFederatedSession).not.toHaveBeenCalled();
	});

	it('ignores everything while federated calls are off', async () => {
		configureMatrixRTC({ enabled: false, profile: 'compatibility' });

		await handleMatrixRTCEvent(event());

		expect(rooms.findOneFederatedByMrid).not.toHaveBeenCalled();
	});

	it('ignores events about other things', async () => {
		await handleMatrixRTCEvent(event({ type: 'm.room.message', content: { body: 'hi' } }));

		expect(rooms.findOneFederatedByMrid).not.toHaveBeenCalled();
	});

	it('ignores rooms this server does not know', async () => {
		rooms.findOneFederatedByMrid.mockResolvedValue(null);

		await handleMatrixRTCEvent(event());

		expect(sdk.getLatestRoomState).not.toHaveBeenCalled();
	});

	describe('sticky memberships', () => {
		beforeEach(() => {
			sdk.getLatestRoomState.mockResolvedValue(stateOf(joined('@bob:remote.example.org')) as any);
		});

		it('records the member with the expiry the server gives and every identity Element Call may know them by', async () => {
			sdk.getActiveStickyEvents.mockImplementation(async (_roomId, options) =>
				options?.type === 'm.rtc.member' ? [stickyMember({ eventId: '$a', expiresAt: NOW + HOUR - 1000 })] : [],
			);

			await handleMatrixRTCEvent(event({ type: 'm.rtc.member', state_key: undefined }));

			expect(sdk.getActiveStickyEvents).toHaveBeenCalledWith(MRID, { type: 'm.rtc.member', now: NOW });
			expect(sdk.getActiveStickyEvents).toHaveBeenCalledWith(MRID, { type: 'org.matrix.msc4143.rtc.member', now: NOW });
			expect(announcedMemberships()).toEqual([
				expect.objectContaining({
					mode: 'matrix_2_0',
					memberId: 'member-1',
					eventId: '$a',
					transport: { type: 'livekit', serviceUrl: SERVICE_URL },
					livekitIdentity: '@bob:remote.example.org:DEVICEB',
					livekitIdentityAliases: [expect.any(String)],
					callIntent: 'video',
					expiresAt: new Date(NOW + HOUR - 1000),
				}),
			]);
			expect(announcedMemberships()?.[0]).not.toHaveProperty('stateKey');
		});

		it('still records a member Element Call 0.26 announces under the unstable type', async () => {
			const type = 'org.matrix.msc4143.rtc.member';
			sdk.getActiveStickyEvents.mockImplementation(async (_roomId, options) =>
				options?.type === type
					? [
							stickyMember({
								type,
								eventId: '$a',
								expiresAt: NOW + HOUR,
								content: {
									slot_id: 'm.call#ROOM',
									application: { 'type': 'm.call', 'm.call.intent': 'video' },
									transports: { published: [{ type: 'livekit', livekit_service_url: SERVICE_URL }], can_subscribe: ['livekit'] },
									member: { user_id: '@bob:remote.example.org', device_id: 'DEVICEB', id: 'member-1' },
									versions: [],
									msc4354_sticky_key: 'member-1',
								},
							}),
						]
					: [],
			);

			await handleMatrixRTCEvent(event({ type, state_key: undefined }));

			expect(announcedMemberships()).toEqual([
				expect.objectContaining({ mode: 'matrix_2_0', memberId: 'member-1', eventId: '$a', callIntent: 'video' }),
			]);
		});

		it('takes a leave that outlasts the join as the member leaving', async () => {
			sdk.getActiveStickyEvents.mockImplementation(async (_roomId, options) =>
				options?.type === 'm.rtc.member'
					? [
							stickyMember({ eventId: '$join', expiresAt: NOW + HOUR - 5000 }),
							stickyMember({ eventId: '$leave', expiresAt: NOW + HOUR, content: stickyLeave() }),
						]
					: [],
			);

			await handleMatrixRTCEvent(event({ type: 'm.rtc.member', state_key: undefined }));

			expect(announcedMemberships()).toEqual([]);
		});

		it('takes the join that outlasts an older leave', async () => {
			sdk.getActiveStickyEvents.mockImplementation(async (_roomId, options) =>
				options?.type === 'm.rtc.member'
					? [
							stickyMember({ eventId: '$leave', expiresAt: NOW + 1000, content: stickyLeave() }),
							stickyMember({ eventId: '$join', expiresAt: NOW + HOUR }),
						]
					: [],
			);

			await handleMatrixRTCEvent(event({ type: 'm.rtc.member', state_key: undefined }));

			expect(announcedMemberships()).toEqual([expect.objectContaining({ eventId: '$join' })]);
		});
	});

	describe('someone leaving the room', () => {
		const departure = event({ type: 'm.room.member', state_key: '@bob:remote.example.org', content: { membership: 'leave' } });

		it('reads the room again when they were in its call', async () => {
			memberships.findOneRemoteByUserId.mockResolvedValue({ _id: 'membership1' } as any);

			await handleMatrixRTCEvent(departure);

			expect(memberships.findOneRemoteByUserId).toHaveBeenCalledWith(MRID, '@bob:remote.example.org', { projection: { _id: 1 } });
			expect(syncFederatedSession).toHaveBeenCalledTimes(1);
		});

		it('looks for them in the room the event was delivered in', async () => {
			memberships.findOneRemoteByUserId.mockResolvedValue(null);

			await handleMatrixRTCEvent({ ...departure, event: { ...departure.event, room_id: undefined } });

			expect(memberships.findOneRemoteByUserId).toHaveBeenCalledWith(MRID, '@bob:remote.example.org', { projection: { _id: 1 } });
		});

		it('ignores it when they were not', async () => {
			memberships.findOneRemoteByUserId.mockResolvedValue(null);

			await handleMatrixRTCEvent(departure);

			expect(syncFederatedSession).not.toHaveBeenCalled();
		});
	});

	it('reads the room once for every burst of events that arrives while it is being read', async () => {
		let release: () => void = () => undefined;
		sdk.getLatestRoomState.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					release = () => resolve(stateOf() as any);
				}),
		);

		const first = handleMatrixRTCEvent(event());
		await new Promise(process.nextTick);
		const burst = [handleMatrixRTCEvent(event()), handleMatrixRTCEvent(event()), handleMatrixRTCEvent(event())];
		await new Promise(process.nextTick);
		release();
		await Promise.all([first, ...burst]);

		expect(sdk.getLatestRoomState).toHaveBeenCalledTimes(2);
	});
});

describe('rings and declines from other servers', () => {
	const users = jest.mocked(Users);
	const ringFromFederation = jest.mocked(VideoConf.ringFromFederation);
	const declineCall = jest.mocked(VideoConf.declineCall);

	const ringContent = (overrides: Record<string, unknown> = {}) => ({
		'slot_id': 'm.call#ROOM',
		'm.mentions': { user_ids: ['@alice:rc.example.com'] },
		'notification_type': 'ring',
		'm.relates_to': { rel_type: 'm.reference', event_id: '$bob_membership' },
		'sender_ts': NOW - 1000,
		'lifetime': 90_000,
		'msc4354_sticky_key': 'm.call#ROOM',
		...overrides,
	});

	const ring = (content = ringContent(), originServerTs = NOW - 1000) =>
		({
			event_id: '$ring',
			room_id: MRID,
			event: {
				type: 'org.matrix.msc4075.rtc.notification',
				room_id: MRID,
				sender: '@bob:remote.example.org',
				origin_server_ts: originServerTs,
				content,
			},
		}) as any;

	const subscriptions = jest.mocked(Subscriptions);

	const bobMembership = { _id: 'm-bob', uid: 'bob', callId: 'call1', userId: '@bob:remote.example.org', expiresAt: new Date(NOW + HOUR) };

	/** The local users joined to the room, by id: only they have a subscription to it without a status. */
	const subscribed = (...uids: string[]) =>
		subscriptions.findByRoomIdAndUserIds.mockImplementation((_rid, userIds) =>
			cursorOf(uids.filter((uid) => userIds.includes(uid)).map((uid) => ({ u: { _id: uid } }))),
		);

	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.getLatestRoomState.mockResolvedValue(stateOf() as any);
		rooms.findOneFederatedByMrid.mockResolvedValue(room as any);
		memberships.findRemoteByRoom.mockReturnValue(cursorOf([]));
		memberships.findOneRemoteByEventIdAndUserId.mockResolvedValue(bobMembership as any);
		memberships.findOneLatestLiveRemoteByUserId.mockResolvedValue(null);
		users.findByUsernames.mockReturnValue(cursorOf([{ _id: 'alice', username: 'alice' }]));
		users.findByIds.mockReturnValue(cursorOf([]));
		subscribed('alice');
		jest
			.mocked(getOrCreateFederatedUser)
			.mockImplementation(async (userId: string) => ({ _id: `uid-of-${userId}`, username: userId }) as any);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('rings the users here it mentions, in the conference of the membership it relates to', async () => {
		await handleMatrixRTCEvent(ring());

		expect(memberships.findOneRemoteByEventIdAndUserId).toHaveBeenCalledWith(MRID, '$bob_membership', '@bob:remote.example.org');
		expect(users.findByUsernames).toHaveBeenCalledWith(['alice'], expect.anything());
		expect(users.findByIds).not.toHaveBeenCalled();
		expect(ringFromFederation).toHaveBeenCalledWith('call1', 'bob', ['alice']);
	});

	// The caller's newest device may be the one gone stale while an older one is still in the call.
	it("falls back to the caller's latest membership that still counts when the ring relates to one no longer on record", async () => {
		memberships.findOneRemoteByEventIdAndUserId.mockResolvedValue(null);
		memberships.findOneLatestLiveRemoteByUserId.mockResolvedValue(bobMembership as any);

		await handleMatrixRTCEvent(ring());

		expect(memberships.findOneLatestLiveRemoteByUserId).toHaveBeenCalledWith(MRID, '@bob:remote.example.org', new Date(NOW));
		expect(ringFromFederation).toHaveBeenCalledWith('call1', 'bob', ['alice']);
	});

	it('remembers who the ring rang, so their decline can relate to it', async () => {
		await handleMatrixRTCEvent(ring());

		expect(memberships.setNotificationById).toHaveBeenCalledWith('m-bob', { eventId: '$ring', userIds: ['@alice:rc.example.com'] });
	});

	it('rings everyone here in a direct message rung as a whole, as Element rings one', async () => {
		rooms.findOneFederatedByMrid.mockResolvedValue({ ...room, t: 'd', uids: ['alice', 'bob'] } as any);
		users.findByUsernames.mockReturnValue(cursorOf([]));
		users.findByIds.mockReturnValue(
			cursorOf([
				{ _id: 'alice', username: 'alice' },
				{ _id: 'bob', username: '@bob:remote.example.org', federated: true, federation: { version: 1, mui: '@bob:remote.example.org' } },
			]),
		);

		await handleMatrixRTCEvent(ring(ringContent({ 'm.mentions': { user_ids: [], room: true } })));

		expect(users.findByIds).toHaveBeenCalledWith(['alice', 'bob'], expect.anything());
		expect(ringFromFederation).toHaveBeenCalledWith('call1', 'bob', ['alice']);
	});

	it('finds the conference of a caller whose membership is not attached to one yet', async () => {
		memberships.findOneRemoteByEventIdAndUserId.mockResolvedValue({ ...bobMembership, callId: undefined } as any);
		syncFederatedSession.mockResolvedValue('call2');

		await handleMatrixRTCEvent(ring());

		expect(syncFederatedSession).toHaveBeenCalledWith('room1', { mrid: MRID, slotId: 'm.call#ROOM' });
		expect(ringFromFederation).toHaveBeenCalledWith('call2', 'bob', ['alice']);
	});

	// alice is still found here: what stops these is the ring itself, not a lack of callees.
	it.each([
		['a ring past its lifetime', ringContent({ sender_ts: NOW - 90_001 }), NOW - 90_001],
		['a mere notification', ringContent({ notification_type: 'notification' }), NOW - 1000],
		['a ring in another slot', ringContent({ slot_id: 'm.call#other' }), NOW - 1000],
	])('rings nobody for %s', async (_, content, originServerTs) => {
		await handleMatrixRTCEvent(ring(content, originServerTs));

		expect(users.findByUsernames).not.toHaveBeenCalled();
		expect(ringFromFederation).not.toHaveBeenCalled();
	});

	it('rings nobody for a ring that mentions nobody here', async () => {
		users.findByUsernames.mockReturnValue(cursorOf([]));

		await handleMatrixRTCEvent(ring(ringContent({ 'm.mentions': { user_ids: ['@carol:remote.example.org'] } })));

		expect(ringFromFederation).not.toHaveBeenCalled();
	});

	it('rings only once the membership event that arrived before the ring has been read', async () => {
		let release: () => void = () => undefined;
		sdk.getLatestRoomState.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					release = () => resolve(stateOf() as any);
				}),
		);

		const session = handleMatrixRTCEvent(event());
		const rung = handleMatrixRTCEvent(ring());
		await new Promise(process.nextTick);

		expect(ringFromFederation).not.toHaveBeenCalled();

		release();
		await Promise.all([session, rung]);

		expect(ringFromFederation).toHaveBeenCalledWith('call1', 'bob', ['alice']);
	});

	it('rings nobody here who is not joined to the room, and adds them to no conference', async () => {
		subscribed();

		await handleMatrixRTCEvent(ring());

		expect(subscriptions.findByRoomIdAndUserIds).toHaveBeenCalledWith('room1', ['alice'], expect.anything());
		expect(ringFromFederation).not.toHaveBeenCalled();
		expect(memberships.setNotificationById).not.toHaveBeenCalled();
	});

	it('rings nobody here who is only invited to the room', async () => {
		subscriptions.findByRoomIdAndUserIds.mockReturnValue(cursorOf([{ u: { _id: 'alice' }, status: 'INVITED' }]));

		await handleMatrixRTCEvent(ring());

		expect(ringFromFederation).not.toHaveBeenCalled();
	});

	it('rings only the mentioned users here who are joined to the room', async () => {
		users.findByUsernames.mockReturnValue(
			cursorOf([
				{ _id: 'alice', username: 'alice' },
				{ _id: 'eve', username: 'eve' },
			]),
		);

		await handleMatrixRTCEvent(ring(ringContent({ 'm.mentions': { user_ids: ['@alice:rc.example.com', '@eve:rc.example.com'] } })));

		expect(ringFromFederation).toHaveBeenCalledWith('call1', 'bob', ['alice']);
		expect(memberships.setNotificationById).toHaveBeenCalledWith('m-bob', { eventId: '$ring', userIds: ['@alice:rc.example.com'] });
	});

	it('rings nobody for a caller whose membership no longer counts, falling back to one that still does', async () => {
		memberships.findOneRemoteByEventIdAndUserId.mockResolvedValue({ ...bobMembership, expiresAt: new Date(NOW - 1) } as any);

		await handleMatrixRTCEvent(ring());
		expect(ringFromFederation).not.toHaveBeenCalled();

		memberships.findOneLatestLiveRemoteByUserId.mockResolvedValue(bobMembership as any);

		await handleMatrixRTCEvent(ring());
		expect(ringFromFederation).toHaveBeenCalledWith('call1', 'bob', ['alice']);
	});

	it('rings nobody for a caller who is not in the call', async () => {
		memberships.findOneRemoteByEventIdAndUserId.mockResolvedValue(null);

		await handleMatrixRTCEvent(ring());

		expect(ringFromFederation).not.toHaveBeenCalled();
	});

	describe('declines', () => {
		const decline = (sender = '@bob:remote.example.org') =>
			({
				event_id: '$decline',
				room_id: MRID,
				event: {
					type: 'org.matrix.msc4310.rtc.decline',
					room_id: MRID,
					sender,
					origin_server_ts: NOW,
					content: { 'm.relates_to': { rel_type: 'm.reference', event_id: '$our_ring' }, 'msc4354_sticky_key': '$our_ring' },
				},
			}) as any;

		it('records the decline of someone this server rang', async () => {
			memberships.findOneByNotificationEventId.mockResolvedValue({
				local: true,
				callId: 'call1',
				notification: { eventId: '$our_ring', userIds: ['@bob:remote.example.org'] },
			} as any);

			await handleMatrixRTCEvent(decline());

			expect(memberships.findOneByNotificationEventId).toHaveBeenCalledWith('$our_ring');
			expect(declineCall).toHaveBeenCalledWith('uid-of-@bob:remote.example.org', 'call1');
		});

		it('ignores a decline by someone the ring did not ring', async () => {
			memberships.findOneByNotificationEventId.mockResolvedValue({
				local: true,
				callId: 'call1',
				notification: { eventId: '$our_ring', userIds: ['@carol:remote.example.org'] },
			} as any);

			await handleMatrixRTCEvent(decline());

			expect(declineCall).not.toHaveBeenCalled();
		});

		it('ignores a decline of a ring this server did not send', async () => {
			memberships.findOneByNotificationEventId.mockResolvedValue(null);

			await handleMatrixRTCEvent(decline());

			expect(declineCall).not.toHaveBeenCalled();
		});
	});
});

// What Element Call 0.26 sends: a hand is a reaction to the raiser's own membership, lowered by redacting it, and a
// call reaction references that membership.
describe('hands and reactions from other servers', () => {
	const setMemberFederation = jest.mocked(VideoConf.setMemberFederation);
	const broadcastFederatedReaction = jest.mocked(VideoConf.broadcastFederatedReaction);

	const bob = {
		_id: 'm-bob',
		uid: 'bob',
		callId: 'call1',
		mrid: MRID,
		local: false,
		userId: '@bob:remote.example.org',
		eventId: '$bob_membership',
		serverName: 'remote.example.org',
		transport: { type: 'livekit', serviceUrl: SERVICE_URL },
		livekitIdentity: '@bob:remote.example.org:BOBDEVICE',
		livekitIdentityAliases: [],
		expiresAt: new Date(NOW + 60_000),
	};

	const fromBob = (type: string, content: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
		({
			event_id: '$event',
			room_id: MRID,
			event: { type, room_id: MRID, sender: '@bob:remote.example.org', origin_server_ts: NOW - 1000, content, ...extra },
		}) as any;

	const raiseHand = () => fromBob('m.reaction', { 'm.relates_to': { rel_type: 'm.annotation', event_id: '$bob_membership', key: '🖐️' } });

	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		rooms.findOneFederatedByMrid.mockResolvedValue(room as any);
		memberships.findOneRemoteByEventIdAndUserId.mockResolvedValue(bob as any);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('raises the hand of the member whose own membership the reaction annotates, on their roster entry', async () => {
		await handleMatrixRTCEvent(raiseHand());

		expect(memberships.findOneRemoteByEventIdAndUserId).toHaveBeenCalledWith(MRID, '$bob_membership', '@bob:remote.example.org');
		expect(memberships.setHandById).toHaveBeenCalledWith('m-bob', { eventId: '$event', raisedAt: new Date(NOW - 1000) });
		expect(setMemberFederation).toHaveBeenCalledWith(
			'call1',
			'bob',
			expect.objectContaining({ serverName: 'remote.example.org', local: false, handRaisedAt: new Date(NOW - 1000) }),
		);
	});

	it('ignores a hand raised or a reaction sent on a membership that no longer counts', async () => {
		memberships.findOneRemoteByEventIdAndUserId.mockResolvedValue({ ...bob, expiresAt: new Date(NOW - 1) } as any);

		await handleMatrixRTCEvent(raiseHand());
		await handleMatrixRTCEvent(
			fromBob('io.element.call.reaction', {
				'name': 'party',
				'emoji': '🎉',
				'm.relates_to': { rel_type: 'm.reference', event_id: '$bob_membership' },
			}),
		);

		expect(memberships.setHandById).not.toHaveBeenCalled();
		expect(broadcastFederatedReaction).not.toHaveBeenCalled();
	});

	it('ignores a hand raised on someone else membership', async () => {
		memberships.findOneRemoteByEventIdAndUserId.mockResolvedValue(null);

		await handleMatrixRTCEvent(raiseHand());

		expect(memberships.setHandById).not.toHaveBeenCalled();
		expect(setMemberFederation).not.toHaveBeenCalled();
	});

	it('lowers the hand when the reaction that raised it is redacted', async () => {
		memberships.findOneRemoteByHandEventId.mockResolvedValue({ ...bob, hand: { eventId: '$hand', raisedAt: new Date(NOW) } } as any);

		await handleMatrixRTCEvent(fromBob('m.room.redaction', {}, { redacts: '$hand' }));

		expect(memberships.findOneRemoteByHandEventId).toHaveBeenCalledWith(MRID, '$hand');
		expect(memberships.setHandById).toHaveBeenCalledWith('m-bob', null);
		expect(setMemberFederation.mock.calls[0][2]).not.toHaveProperty('handRaisedAt');
	});

	it('reads the redacted event from the content, where room version 11 puts it', async () => {
		memberships.findOneRemoteByHandEventId.mockResolvedValue({ ...bob, hand: { eventId: '$hand', raisedAt: new Date(NOW) } } as any);

		await handleMatrixRTCEvent(fromBob('m.room.redaction', { redacts: '$hand' }));

		expect(memberships.setHandById).toHaveBeenCalledWith('m-bob', null);
	});

	it('ignores redactions of anything but a raised hand', async () => {
		memberships.findOneRemoteByHandEventId.mockResolvedValue(null);

		await handleMatrixRTCEvent(fromBob('m.room.redaction', {}, { redacts: '$message' }));

		expect(memberships.setHandById).not.toHaveBeenCalled();
	});

	it('shows this server members a reaction from a member of another server', async () => {
		await handleMatrixRTCEvent(
			fromBob('io.element.call.reaction', { 'm.relates_to': { rel_type: 'm.reference', event_id: '$bob_membership' }, 'emoji': '👏' }),
		);

		expect(broadcastFederatedReaction).toHaveBeenCalledWith('call1', 'bob', '👏', '$event');
	});

	it('lets a reaction that arrives long after it was sent go', async () => {
		const late = fromBob('io.element.call.reaction', {
			'm.relates_to': { rel_type: 'm.reference', event_id: '$bob_membership' },
			'emoji': '👏',
		});
		late.event.origin_server_ts = NOW - 60_000;

		await handleMatrixRTCEvent(late);

		expect(broadcastFederatedReaction).not.toHaveBeenCalled();
	});
});
