import { VideoConf } from '@rocket.chat/core-services';
import type { IMatrixRTCMembership, IUser, IVideoConference } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { MatrixRTCMemberships } from '@rocket.chat/models';

import { configureMatrixRTC } from './config';
import { liveKitRoomAliasFor } from './derive';
import { setMatrixRTCLiveKitIssuer } from './issuer';
import {
	MEMBERSHIP_REFRESH_HEADROOM_MS,
	closeRTCMediaRoom,
	declineRTCSession,
	joinRTCSession,
	leaveRTCSession,
	notifyRTCSession,
	sendRTCHand,
	sendRTCReaction,
} from './session';

jest.mock('@rocket.chat/core-services', () => ({
	VideoConf: { setMemberFederation: jest.fn() },
}));

jest.mock('@rocket.chat/models', () => ({
	MatrixRTCMemberships: {
		findOneActiveLocal: jest.fn(),
		insertOne: jest.fn(),
		updateAnnouncementById: jest.fn(),
		findLocalByCallIdAndUid: jest.fn(),
		removeByIds: jest.fn(),
		setNotificationById: jest.fn(),
		findOneRemoteRinging: jest.fn(),
		setHandById: jest.fn(),
	},
}));

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: {
		getConfig: jest.fn(),
		getLatestRoomState2: jest.fn(),
		getEventById: jest.fn(),
		sendStateEvent: jest.fn(),
		sendStickyEvent: jest.fn(),
		sendReaction: jest.fn(),
		redactMessage: jest.fn(),
		sendCustomEvent: jest.fn(),
	},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: jest.fn().mockImplementation(() => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() })),
}));

const memberships = jest.mocked(MatrixRTCMemberships);
const sdk = jest.mocked(federationSDK);
const setMemberFederation = jest.mocked(VideoConf.setMemberFederation);

const HOUR = 3_600_000;
const SENT_AT = 1_791_374_400_000;
const SERVICE_URL = 'https://rc.example.com/matrixrtc/livekit-jwt';

const call = {
	_id: 'call1',
	rid: 'room1',
	federation: { mrid: '!abc:rc.example.com', slotId: 'm.call#ROOM' },
} as IVideoConference;

const alice = { _id: 'alice-id', username: 'alice' } as IUser;

const storedMembership = (overrides: Partial<IMatrixRTCMembership> = {}): IMatrixRTCMembership => ({
	_id: 'membership1',
	_updatedAt: new Date(SENT_AT),
	rid: 'room1',
	mrid: '!abc:rc.example.com',
	slotId: 'm.call#ROOM',
	callId: 'call1',
	mode: 'compatibility',
	userId: '@alice:rc.example.com',
	uid: 'alice-id',
	local: true,
	deviceId: 'ABCDEFGHIJ',
	memberId: '@alice:rc.example.com:ABCDEFGHIJ',
	stateKey: '_@alice:rc.example.com_ABCDEFGHIJ_m.call',
	eventId: '$join',
	transport: { type: 'livekit', serviceUrl: SERVICE_URL },
	serverName: 'rc.example.com',
	livekitIdentity: '@alice:rc.example.com:ABCDEFGHIJ',
	callIntent: 'video',
	joinedAt: new Date(SENT_AT),
	expiresAt: new Date(SENT_AT + 4 * HOUR),
	...overrides,
});

const cursorOf = <T>(items: T[]) => ({ toArray: jest.fn().mockResolvedValue(items) }) as any;

describe('joinRTCSession', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: SENT_AT, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
		setMatrixRTCLiveKitIssuer({
			getOwnTransport: () => ({ url: 'wss://sfu.rc.example.com', serviceUrl: SERVICE_URL }),
			mintToken: jest.fn(),
			closeRoom: jest.fn(),
		});

		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.getLatestRoomState2.mockResolvedValue({ version: '10' } as any);
		sdk.getEventById.mockResolvedValue({ event: { origin_server_ts: SENT_AT } } as any);
		sdk.sendStateEvent.mockResolvedValue({ eventId: '$join' } as any);
		memberships.findOneActiveLocal.mockResolvedValue(null);
		memberships.insertOne.mockResolvedValue({ insertedId: 'membership1' } as any);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('announces a new member as Element Call does by default, under a state key of their own device', async () => {
		await joinRTCSession(call, alice);

		expect(sdk.sendStateEvent).toHaveBeenCalledTimes(1);
		const [roomId, type, stateKey, content, sender] = sdk.sendStateEvent.mock.calls[0];
		const deviceId = content.device_id as string;

		expect(deviceId).toMatch(/^[A-Z]{10}$/);
		expect([roomId, type, stateKey, sender]).toEqual([
			'!abc:rc.example.com',
			'org.matrix.msc3401.call.member',
			`_@alice:rc.example.com_${deviceId}_m.call`,
			'@alice:rc.example.com',
		]);
		expect(content).toEqual({
			'application': 'm.call',
			'call_id': '',
			'scope': 'm.room',
			'device_id': deviceId,
			'membershipID': `@alice:rc.example.com:${deviceId}`,
			'expires': 4 * HOUR,
			'm.call.intent': 'video',
			'focus_active': { type: 'livekit', focus_selection: 'multi_sfu' },
			'foci_preferred': [{ type: 'livekit', livekit_service_url: SERVICE_URL }],
		});
	});

	it('records the membership as this server announced it, with the identity /sfu/get readers expect', async () => {
		const membership = await joinRTCSession(call, alice);
		const { deviceId } = membership;

		expect(membership).toMatchObject({
			_id: 'membership1',
			rid: 'room1',
			mrid: '!abc:rc.example.com',
			slotId: 'm.call#ROOM',
			callId: 'call1',
			mode: 'compatibility',
			userId: '@alice:rc.example.com',
			uid: 'alice-id',
			local: true,
			memberId: `@alice:rc.example.com:${deviceId}`,
			stateKey: `_@alice:rc.example.com_${deviceId}_m.call`,
			eventId: '$join',
			transport: { type: 'livekit', serviceUrl: SERVICE_URL },
			serverName: 'rc.example.com',
			livekitIdentity: `@alice:rc.example.com:${deviceId}`,
			joinedAt: new Date(SENT_AT),
			expiresAt: new Date(SENT_AT + 4 * HOUR),
		});
		expect(memberships.insertOne).toHaveBeenCalledWith(expect.objectContaining({ uid: 'alice-id', local: true }));
	});

	it('puts the membership on the member roster entry', async () => {
		const { deviceId } = await joinRTCSession(call, alice);

		expect(setMemberFederation).toHaveBeenCalledWith('call1', 'alice-id', {
			serverName: 'rc.example.com',
			transport: SERVICE_URL,
			livekitIdentity: `@alice:rc.example.com:${deviceId}`,
			local: true,
		});
	});

	it('drops the state key prefix in rooms whose version lets users own their key', async () => {
		sdk.getLatestRoomState2.mockResolvedValue({ version: 'org.matrix.msc3757.11' } as any);
		const otherRoomCall = { ...call, _id: 'call2', federation: { mrid: '!def:rc.example.com', slotId: 'm.call#ROOM' } } as IVideoConference;

		const { deviceId } = await joinRTCSession(otherRoomCall, alice);

		expect(sdk.sendStateEvent.mock.calls[0][2]).toBe(`@alice:rc.example.com_${deviceId}_m.call`);
	});

	it('returns the membership that still counts instead of announcing another', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership());

		await expect(joinRTCSession(call, alice)).resolves.toMatchObject({ _id: 'membership1', eventId: '$join' });

		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		expect(memberships.insertOne).not.toHaveBeenCalled();
		expect(setMemberFederation).toHaveBeenCalledWith(
			'call1',
			'alice-id',
			expect.objectContaining({ livekitIdentity: '@alice:rc.example.com:ABCDEFGHIJ' }),
		);
	});

	it('announces once for joins that arrive together, as a join and a token request do', async () => {
		let stored: IMatrixRTCMembership | null = null;
		memberships.findOneActiveLocal.mockImplementation(async () => stored);
		memberships.insertOne.mockImplementation(async (doc) => {
			stored = { ...(doc as IMatrixRTCMembership), _id: 'membership1' };
			return { insertedId: 'membership1' } as any;
		});

		const [first, second] = await Promise.all([joinRTCSession(call, alice), joinRTCSession(call, alice)]);

		expect(sdk.sendStateEvent).toHaveBeenCalledTimes(1);
		expect(second.livekitIdentity).toBe(first.livekitIdentity);
	});

	it('fails clearly, announcing nothing, while LiveKit is not configured', async () => {
		setMatrixRTCLiveKitIssuer(undefined);

		await expect(joinRTCSession(call, alice)).rejects.toThrow(/LiveKit is not configured/);
		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
	});

	it('refuses a conference that is not in a federated room', async () => {
		await expect(joinRTCSession({ ...call, federation: undefined } as IVideoConference, alice)).rejects.toThrow(/not in a federated room/);
		expect(memberships.findOneActiveLocal).not.toHaveBeenCalled();
	});

	describe('refreshing', () => {
		it('leaves a membership alone while it counts for longer than the headroom', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - MEMBERSHIP_REFRESH_HEADROOM_MS - 1);
			memberships.findOneActiveLocal.mockResolvedValue(storedMembership());

			await joinRTCSession(call, alice);

			expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		});

		it('announces it again before it runs out, from its first announcement and for longer', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - MEMBERSHIP_REFRESH_HEADROOM_MS);
			memberships.findOneActiveLocal.mockResolvedValue(storedMembership());
			sdk.sendStateEvent.mockResolvedValue({ eventId: '$refresh' } as any);

			const membership = await joinRTCSession(call, alice);

			const [, , stateKey, content] = sdk.sendStateEvent.mock.calls[0];
			expect(stateKey).toBe('_@alice:rc.example.com_ABCDEFGHIJ_m.call');
			expect(content).toMatchObject({ device_id: 'ABCDEFGHIJ', created_ts: SENT_AT, expires: 8 * HOUR });
			expect(membership).toMatchObject({ eventId: '$refresh', expiresAt: new Date(SENT_AT + 8 * HOUR) });
			expect(memberships.updateAnnouncementById).toHaveBeenCalledWith('membership1', {
				eventId: '$refresh',
				expiresAt: new Date(SENT_AT + 8 * HOUR),
			});
		});

		it('grows the expiry again on the next refresh, so the content always changes', async () => {
			jest.setSystemTime(SENT_AT + 8 * HOUR - 1000);
			memberships.findOneActiveLocal.mockResolvedValue(storedMembership({ expiresAt: new Date(SENT_AT + 8 * HOUR) }));

			await joinRTCSession(call, alice);

			expect(sdk.sendStateEvent.mock.calls[0][3]).toMatchObject({ created_ts: SENT_AT, expires: 12 * HOUR });
		});

		// Element Call counts a hand only while the event it reacts to is the member's current membership.
		it('raises a raised hand again on the refreshed membership, and takes back the old one', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			const raisedAt = new Date(SENT_AT + HOUR);
			memberships.findOneActiveLocal.mockResolvedValue(storedMembership({ hand: { eventId: '$hand', raisedAt } }));
			sdk.sendStateEvent.mockResolvedValue({ eventId: '$refresh' } as any);
			sdk.sendReaction.mockResolvedValue('$hand2');

			const membership = await joinRTCSession(call, alice);

			expect(sdk.sendReaction).toHaveBeenCalledWith('!abc:rc.example.com', '$refresh', '🖐️', '@alice:rc.example.com');
			expect(sdk.redactMessage).toHaveBeenCalledWith('!abc:rc.example.com', '$hand');
			expect(memberships.setHandById).toHaveBeenCalledWith('membership1', { eventId: '$hand2', raisedAt });
			expect(membership.hand).toEqual({ eventId: '$hand2', raisedAt });
		});

		it('keeps the membership that still counts when the refresh fails', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			memberships.findOneActiveLocal.mockResolvedValue(storedMembership());
			sdk.sendStateEvent.mockRejectedValue(new Error('rejected'));

			await expect(joinRTCSession(call, alice)).resolves.toMatchObject({ eventId: '$join' });
			expect(memberships.updateAnnouncementById).not.toHaveBeenCalled();
		});
	});
});

describe('leaveRTCSession', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		sdk.sendStateEvent.mockResolvedValue({ eventId: '$leave' } as any);
	});

	it('withdraws every device this server announced for the member, with the empty state Element leaves with', async () => {
		memberships.findLocalByCallIdAndUid.mockReturnValue(
			cursorOf([
				storedMembership(),
				storedMembership({ _id: 'membership2', userId: '@alice:rc.example.com', stateKey: '_@alice:rc.example.com_KLMNOPQRST_m.call' }),
			]),
		);

		await leaveRTCSession(call, 'alice-id');

		expect(memberships.findLocalByCallIdAndUid).toHaveBeenCalledWith('call1', 'alice-id');
		expect(sdk.sendStateEvent.mock.calls).toEqual([
			['!abc:rc.example.com', 'org.matrix.msc3401.call.member', '_@alice:rc.example.com_ABCDEFGHIJ_m.call', {}, '@alice:rc.example.com'],
			['!abc:rc.example.com', 'org.matrix.msc3401.call.member', '_@alice:rc.example.com_KLMNOPQRST_m.call', {}, '@alice:rc.example.com'],
		]);
		expect(memberships.removeByIds).toHaveBeenCalledWith(['membership1', 'membership2']);
	});

	it('forgets the membership even when the leave cannot be sent: it runs out anyway', async () => {
		memberships.findLocalByCallIdAndUid.mockReturnValue(cursorOf([storedMembership()]));
		sdk.sendStateEvent.mockRejectedValue(new Error('unreachable'));

		await expect(leaveRTCSession(call, 'alice-id')).resolves.toBeUndefined();
		expect(memberships.removeByIds).toHaveBeenCalledWith(['membership1']);
	});

	it('does nothing for a member this server never announced', async () => {
		memberships.findLocalByCallIdAndUid.mockReturnValue(cursorOf([]));

		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		expect(memberships.removeByIds).not.toHaveBeenCalled();
	});
});

describe('notifyRTCSession', () => {
	const bob = {
		_id: 'bob-id',
		username: '@bob:remote.example.org',
		federated: true,
		federation: { version: 1, mui: '@bob:remote.example.org', origin: 'remote.example.org' },
	} as unknown as IUser;

	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: SENT_AT, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.sendCustomEvent.mockResolvedValue({ eventId: '$ring' } as any);
		sdk.sendStickyEvent.mockResolvedValue({ eventId: '$ring' } as any);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	const ring = {
		'slot_id': 'm.call#ROOM',
		'm.mentions': { user_ids: ['@bob:remote.example.org'] },
		'notification_type': 'ring',
		'm.relates_to': { rel_type: 'm.reference', event_id: '$join' },
		'sender_ts': SENT_AT,
		'lifetime': 90_000,
		'm.call.intent': 'video',
	};

	it('rings the callee beside a state membership with a plain event, mentioning them and relating to the caller membership', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership());

		await notifyRTCSession(call, alice, [bob], 'ring');

		expect(sdk.sendCustomEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'org.matrix.msc4075.rtc.notification',
			ring,
			'@alice:rc.example.com',
		);
		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
	});

	it('rings the callee beside a sticky membership as Element Call does, sticky for 20 s past the ring', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership({ mode: 'matrix_2_0', stateKey: undefined }));

		await notifyRTCSession(call, alice, [bob], 'ring');

		expect(sdk.sendStickyEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'org.matrix.msc4075.rtc.notification',
			{ ...ring, msc4354_sticky_key: 'm.call#ROOM' },
			'@alice:rc.example.com',
			110_000,
		);
		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
	});

	it('remembers the ring, which a decline relates to', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership());

		await notifyRTCSession(call, alice, [bob], 'ring');

		expect(memberships.setNotificationById).toHaveBeenCalledWith('membership1', { eventId: '$ring', userIds: ['@bob:remote.example.org'] });
	});

	it('cannot ring for a caller who is not announced: the ring would relate to nothing', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(null);

		await expect(notifyRTCSession(call, alice, [bob], 'ring')).rejects.toThrow(/no membership/);
		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
	});
});

describe('declineRTCSession', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.sendCustomEvent.mockResolvedValue({ eventId: '$decline' } as any);
		sdk.sendStickyEvent.mockResolvedValue({ eventId: '$decline' } as any);
	});

	afterEach(() => {
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
	});

	const ringer = () => storedMembership({ local: false, notification: { eventId: '$ring', userIds: ['@alice:rc.example.com'] } });

	it('turns down the ring that rang the user with a plain event in the compatibility profile', async () => {
		memberships.findOneRemoteRinging.mockResolvedValue(ringer());

		await declineRTCSession(call, alice);

		expect(memberships.findOneRemoteRinging).toHaveBeenCalledWith('call1', '@alice:rc.example.com');
		expect(sdk.sendCustomEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'org.matrix.msc4310.rtc.decline',
			{ 'm.relates_to': { rel_type: 'm.reference', event_id: '$ring' } },
			'@alice:rc.example.com',
		);
		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
	});

	it('turns down the ring sticky, as js-sdk does, in the Matrix 2.0 profile', async () => {
		configureMatrixRTC({ enabled: true, profile: 'matrix_2_0' });
		memberships.findOneRemoteRinging.mockResolvedValue(ringer());

		await declineRTCSession(call, alice);

		expect(sdk.sendStickyEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'org.matrix.msc4310.rtc.decline',
			{ 'm.relates_to': { rel_type: 'm.reference', event_id: '$ring' }, 'msc4354_sticky_key': '$ring' },
			'@alice:rc.example.com',
			120_000,
		);
		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
	});

	it('sends nothing when no other server rang the user', async () => {
		memberships.findOneRemoteRinging.mockResolvedValue(null);

		await declineRTCSession(call, alice);

		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
	});
});

describe('the Matrix 2.0 profile', () => {
	const WSS = 'wss://sfu.rc.example.com';

	const stickyMembership = (overrides: Partial<IMatrixRTCMembership> = {}): IMatrixRTCMembership =>
		storedMembership({
			mode: 'matrix_2_0',
			stateKey: undefined,
			memberId: '2f4c3a1e-8d1b-4c39-9b1f-0a7e6c2d5b10',
			livekitIdentity: 'H3',
			expiresAt: new Date(SENT_AT + HOUR),
			...overrides,
		});

	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: SENT_AT, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

		setMatrixRTCLiveKitIssuer({ getOwnTransport: () => ({ url: WSS, serviceUrl: SERVICE_URL }), mintToken: jest.fn() });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.getEventById.mockResolvedValue({ event: { origin_server_ts: SENT_AT } } as any);
		sdk.sendStickyEvent.mockResolvedValue({ eventId: '$sticky' } as any);
		memberships.findOneActiveLocal.mockResolvedValue(null);
		memberships.insertOne.mockResolvedValue({ insertedId: 'membership1' } as any);
	});

	afterEach(() => {
		jest.useRealTimers();
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
	});

	it('announces a sticky membership for an hour, naming the token service, under a fresh member id', async () => {
		configureMatrixRTC({ enabled: true, profile: 'matrix_2_0' });

		const membership = await joinRTCSession(call, alice);

		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		expect(sdk.sendStickyEvent).toHaveBeenCalledTimes(1);
		const [roomId, type, content, sender, duration] = sdk.sendStickyEvent.mock.calls[0];
		expect(membership.memberId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
		expect([roomId, type, sender, duration]).toEqual(['!abc:rc.example.com', 'm.rtc.member', '@alice:rc.example.com', HOUR]);
		expect(content).toEqual({
			slot_id: 'm.call#ROOM',
			application: { type: 'm.call', intent: 'm.video' },
			transports: { published: [{ type: 'm.livekit', livekit_service_url: SERVICE_URL }], can_subscribe: ['m.livekit'] },
			member: { device_id: membership.deviceId, user_id: '@alice:rc.example.com', id: membership.memberId, membership: 'join' },
			msc4354_sticky_key: membership.memberId,
		});
	});

	it('mints, in matrix_2_0, the identity current Element Call derives from a token-service membership', async () => {
		configureMatrixRTC({ enabled: true, profile: 'matrix_2_0' });

		const membership = await joinRTCSession(call, alice);

		expect(membership).toMatchObject({
			mode: 'matrix_2_0',
			eventId: '$sticky',
			transport: { type: 'livekit', serviceUrl: SERVICE_URL },
			livekitIdentity: `@alice:rc.example.com:${membership.deviceId}`,
			joinedAt: new Date(SENT_AT),
			expiresAt: new Date(SENT_AT + HOUR),
		});
		expect(membership).not.toHaveProperty('stateKey');
		expect(setMemberFederation).toHaveBeenCalledWith('call1', 'alice-id', expect.objectContaining({ transport: SERVICE_URL }));
	});

	it('sends the same membership again before the hour runs out', async () => {
		jest.setSystemTime(SENT_AT + HOUR - MEMBERSHIP_REFRESH_HEADROOM_MS);
		memberships.findOneActiveLocal.mockResolvedValue(stickyMembership());
		sdk.getEventById.mockResolvedValue({ event: { origin_server_ts: SENT_AT + HOUR - MEMBERSHIP_REFRESH_HEADROOM_MS } } as any);

		const membership = await joinRTCSession(call, alice);

		const [, type, content, , duration] = sdk.sendStickyEvent.mock.calls[0];
		expect([type, duration]).toEqual(['m.rtc.member', HOUR]);
		expect(content).toMatchObject({ member: { device_id: 'ABCDEFGHIJ', id: '2f4c3a1e-8d1b-4c39-9b1f-0a7e6c2d5b10' } });
		expect(membership).toMatchObject({
			eventId: '$sticky',
			joinedAt: new Date(SENT_AT),
			expiresAt: new Date(SENT_AT + 2 * HOUR - MEMBERSHIP_REFRESH_HEADROOM_MS),
		});
	});

	it('leaves with the leave form, as sticky as the join it supersedes', async () => {
		memberships.findLocalByCallIdAndUid.mockReturnValue(cursorOf([stickyMembership()]));

		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStickyEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'm.rtc.member',
			{
				slot_id: 'm.call#ROOM',
				member: { id: '2f4c3a1e-8d1b-4c39-9b1f-0a7e6c2d5b10', membership: 'leave' },
				msc4354_sticky_key: '2f4c3a1e-8d1b-4c39-9b1f-0a7e6c2d5b10',
			},
			'@alice:rc.example.com',
			HOUR,
		);
		expect(memberships.removeByIds).toHaveBeenCalledWith(['membership1']);
	});

	it('sends no leave for a membership that already stopped counting', async () => {
		memberships.findLocalByCallIdAndUid.mockReturnValue(cursorOf([stickyMembership({ expiresAt: new Date(SENT_AT) })]));

		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
		expect(memberships.removeByIds).toHaveBeenCalledWith(['membership1']);
	});
});

describe('sendRTCHand', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: SENT_AT, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
		sdk.sendReaction.mockResolvedValue('$hand');
		sdk.redactMessage.mockResolvedValue('$redaction');
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('raises the hand as Element Call does: the hand emoji, annotating the member own membership', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership());

		await sendRTCHand(call, alice, true);

		expect(sdk.sendReaction).toHaveBeenCalledWith('!abc:rc.example.com', '$join', '🖐️', '@alice:rc.example.com');
		expect(memberships.setHandById).toHaveBeenCalledWith('membership1', { eventId: '$hand', raisedAt: new Date(SENT_AT) });
	});

	it('lowers it by redacting the reaction that raised it', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT) } }));

		await sendRTCHand(call, alice, false);

		expect(sdk.redactMessage).toHaveBeenCalledWith('!abc:rc.example.com', '$hand');
		expect(memberships.setHandById).toHaveBeenCalledWith('membership1', null);
	});

	it('sends nothing when the hand already is where it was asked to be', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT) } }));
		await sendRTCHand(call, alice, true);

		memberships.findOneActiveLocal.mockResolvedValue(storedMembership());
		await sendRTCHand(call, alice, false);

		expect(sdk.sendReaction).not.toHaveBeenCalled();
		expect(sdk.redactMessage).not.toHaveBeenCalled();
	});

	it('cannot raise a hand for a member who is not announced: it would relate to nothing', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(null);

		await expect(sendRTCHand(call, alice, true)).rejects.toThrow('no membership');
		expect(sdk.sendReaction).not.toHaveBeenCalled();
	});
});

describe('sendRTCReaction', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
	});

	it('sends the reaction as Element Call does, referencing the member own membership', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership());

		await sendRTCReaction(call, alice, '🎉');

		expect(sdk.sendCustomEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'io.element.call.reaction',
			{ 'm.relates_to': { rel_type: 'm.reference', event_id: '$join' }, 'emoji': '🎉' },
			'@alice:rc.example.com',
		);
	});
});

describe('while calls in federated rooms are off', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		configureMatrixRTC({ enabled: false, profile: 'matrix_2_0' });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
	});

	afterEach(() => {
		configureMatrixRTC({ enabled: true, profile: 'compatibility' });
	});

	it('announces no member', async () => {
		await expect(joinRTCSession(call, alice)).rejects.toThrow('disabled');

		expect(memberships.findOneActiveLocal).not.toHaveBeenCalled();
		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
	});

	it('rings nobody on other servers', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership());

		await expect(notifyRTCSession(call, alice, [], 'ring')).rejects.toThrow('disabled');

		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
	});

	it('raises no hand and sends no reaction', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership());

		await expect(sendRTCHand(call, alice, true)).rejects.toThrow('disabled');
		await expect(sendRTCReaction(call, alice, '🎉')).rejects.toThrow('disabled');

		expect(sdk.sendReaction).not.toHaveBeenCalled();
		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
	});

	it('still lowers a raised hand, so the other servers stop showing it', async () => {
		memberships.findOneActiveLocal.mockResolvedValue(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT) } }));
		sdk.redactMessage.mockResolvedValue('$redaction' as any);

		await sendRTCHand(call, alice, false);

		expect(sdk.redactMessage).toHaveBeenCalledWith('!abc:rc.example.com', '$hand');
	});

	it('turns down no ring', async () => {
		memberships.findOneRemoteRinging.mockResolvedValue(
			storedMembership({ local: false, notification: { eventId: '$ring', userIds: ['@alice:rc.example.com'] } }),
		);

		await declineRTCSession(call, alice);

		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
	});

	it('forgets a sticky membership announced before, which runs out on its own', async () => {
		memberships.findLocalByCallIdAndUid.mockReturnValue(
			cursorOf([storedMembership({ mode: 'matrix_2_0', stateKey: undefined, expiresAt: new Date(Date.now() + HOUR) })]),
		);

		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStickyEvent).not.toHaveBeenCalled();
		expect(memberships.removeByIds).toHaveBeenCalledWith(['membership1']);
	});
});

describe('closeRTCMediaRoom', () => {
	afterEach(() => setMatrixRTCLiveKitIssuer(undefined));

	it("closes the SFU room every server's members of the session meet in", async () => {
		const closeRoom = jest.fn(async () => undefined);
		setMatrixRTCLiveKitIssuer({ getOwnTransport: jest.fn(), mintToken: jest.fn(), closeRoom });

		await closeRTCMediaRoom({ mrid: '!room:rc1', slotId: 'm.call#ROOM' });

		expect(closeRoom).toHaveBeenCalledWith(liveKitRoomAliasFor('!room:rc1', 'm.call#ROOM'));
	});

	it('does nothing while LiveKit is not configured', async () => {
		await expect(closeRTCMediaRoom({ mrid: '!room:rc1', slotId: 'm.call#ROOM' })).resolves.toBeUndefined();
	});
});
