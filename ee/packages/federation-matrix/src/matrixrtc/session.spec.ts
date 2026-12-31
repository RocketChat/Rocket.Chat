import { VideoConf } from '@rocket.chat/core-services';
import type { IMatrixRTCMembership, IUser, IVideoConference, MatrixRTCMembershipClaim } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';
import { MongoServerError } from 'mongodb';

import { configureMatrixRTC } from './config';
import { liveKitRoomAliasFor } from './derive';
import { setMatrixRTCLiveKitIssuer } from './issuer';
import {
	ANNOUNCEMENT_CLAIM_MS,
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

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: {
		getConfig: jest.fn(),
		getLatestRoomState2: jest.fn(),
		getEventById: jest.fn(),
		sendStateEvent: jest.fn(),
		sendReaction: jest.fn(),
		redactMessage: jest.fn(),
		sendCustomEvent: jest.fn(),
	},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: jest.fn().mockImplementation(() => ({ error: jest.fn(), warn: jest.fn(), info: jest.fn(), debug: jest.fn() })),
}));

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

/** The memberships on record, shared by every instance: what another instance does shows up here. */
const store = new Map<string, IMatrixRTCMembership>();
const remember = (membership: IMatrixRTCMembership): void => {
	store.set(membership._id, membership);
};
const onRecord = (): IMatrixRTCMembership[] => [...store.values()];

const duplicateKey = () => new MongoServerError({ message: 'E11000 duplicate key error', code: 11000 });

/** The collection as the unique index on this server's members keeps it: one membership per user and conference. */
const memberships = {
	findOneActiveLocal: jest.fn(
		async (callId: string, uid: string, now = new Date()) =>
			onRecord().find(
				(m) =>
					m.callId === callId && m.uid === uid && m.local && !m.pending && m.expiresAt > now && (!m.leavingUntil || m.leavingUntil > now),
			) ?? null,
	),
	claimLocal: jest.fn(async (claim: MatrixRTCMembershipClaim, now = new Date()) => {
		const existing = onRecord().find((m) => m.callId === claim.callId && m.uid === claim.uid && m.local);
		if (existing && existing.expiresAt > now && (!existing.leavingUntil || existing.leavingUntil > now)) {
			throw duplicateKey();
		}
		const claimed = { _id: existing?._id ?? 'membership1', _updatedAt: now, ...claim };
		remember(claimed);
		return { ...claimed };
	}),
	setAnnouncedById: jest.fn(async (_id: string, deviceId: string, announcement: Partial<IMatrixRTCMembership>) => {
		const found = store.get(_id);
		if (found?.deviceId !== deviceId || !found.pending) {
			return false;
		}
		const { pending: _, ...announced } = found;
		remember({ ...announced, ...announcement });
		return true;
	}),
	removeByIdAndDeviceId: jest.fn(async (_id: string, deviceId: string) => store.get(_id)?.deviceId === deviceId && store.delete(_id)),
	removeClaimById: jest.fn(async (_id: string, deviceId: string) => {
		const found = store.get(_id);
		return found?.deviceId === deviceId && !!found.pending && store.delete(_id);
	}),
	markLeavingById: jest.fn(async (_id: string, deviceId: string, until: Date, now = new Date()) => {
		const found = store.get(_id);
		if (found?.deviceId !== deviceId || found.pending || (found.leavingUntil && found.leavingUntil > now)) {
			return false;
		}
		remember({ ...found, leavingUntil: until });
		return true;
	}),
	claimRefreshById: jest.fn(async (_id: string, eventId: string, until: Date, now = new Date()) => {
		const found = store.get(_id);
		if (found?.eventId !== eventId || found.leavingUntil || (found.refreshingUntil && found.refreshingUntil > now)) {
			return false;
		}
		remember({ ...found, refreshingUntil: until });
		return true;
	}),
	updateAnnouncementById: jest.fn(async (_id: string, deviceId: string, announcement: Partial<IMatrixRTCMembership>) => {
		const found = store.get(_id);
		if (found?.deviceId !== deviceId || found.leavingUntil) {
			return false;
		}
		const { refreshingUntil: _, ...rest } = found;
		remember({ ...rest, ...announcement });
		return true;
	}),
	raiseHandById: jest.fn(async (_id: string, membershipEventId: string, hand: IMatrixRTCMembership['hand']) => {
		const found = store.get(_id);
		if (found?.eventId !== membershipEventId || found.hand) {
			return false;
		}
		remember({ ...found, hand });
		return true;
	}),
	moveHandById: jest.fn(async (_id: string, fromHandEventId: string, hand: IMatrixRTCMembership['hand']) => {
		const found = store.get(_id);
		if (found?.hand?.eventId !== fromHandEventId) {
			return false;
		}
		remember({ ...found, hand });
		return true;
	}),
	lowerHandById: jest.fn(async (_id: string, handEventId: string) => {
		const found = store.get(_id);
		if (found?.hand?.eventId !== handEventId) {
			return false;
		}
		const { hand: _, ...lowered } = found;
		remember(lowered);
		return true;
	}),
	findLocalByCallIdAndUid: jest.fn((callId: string, uid: string) =>
		cursorOf(onRecord().filter((m) => m.callId === callId && m.uid === uid && m.local)),
	),
	setNotificationById: jest.fn(),
	findOneRemoteRinging: jest.fn(),
};

beforeAll(() => {
	mockModel('MatrixRTCMemberships', memberships);
});

beforeEach(() => {
	store.clear();
});

/** Another instance's claim to announce alice, which it has yet to announce. */
const claimedElsewhere = (overrides: Partial<IMatrixRTCMembership> = {}): IMatrixRTCMembership => {
	const { eventId: _, ...claim } = storedMembership({
		deviceId: 'OTHERINSTA',
		memberId: '@alice:rc.example.com:OTHERINSTA',
		stateKey: '_@alice:rc.example.com_OTHERINSTA_m.call',
		livekitIdentity: '@alice:rc.example.com:OTHERINSTA',
		pending: true,
		joinedAt: new Date(SENT_AT),
		expiresAt: new Date(SENT_AT + ANNOUNCEMENT_CLAIM_MS),
		...overrides,
	});
	return claim;
};

describe('joinRTCSession', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: SENT_AT, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });

		configureMatrixRTC({ enabled: true });
		setMatrixRTCLiveKitIssuer({
			getOwnTransport: () => ({ url: 'wss://sfu.rc.example.com', serviceUrl: SERVICE_URL }),
			mintToken: jest.fn(),
			closeRoom: jest.fn(),
		});

		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.getLatestRoomState2.mockResolvedValue({ version: '10' } as any);
		sdk.getEventById.mockResolvedValue({ event: { origin_server_ts: SENT_AT } } as any);
		sdk.sendStateEvent.mockResolvedValue({ eventId: '$join' } as any);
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
		expect(membership).not.toHaveProperty('pending');
		expect(onRecord()).toEqual([expect.objectContaining({ _id: 'membership1', deviceId, eventId: '$join', joinedAt: new Date(SENT_AT) })]);
		expect(onRecord()[0]).not.toHaveProperty('pending');
	});

	// Two instances can each be asked to join the same member; only the one whose claim stands announces them.
	it('claims the membership before announcing it, in a claim nothing counts as a member', async () => {
		sdk.sendStateEvent.mockImplementation(async () => {
			expect(onRecord()).toEqual([expect.objectContaining({ pending: true, expiresAt: new Date(SENT_AT + ANNOUNCEMENT_CLAIM_MS) })]);
			expect(await memberships.findOneActiveLocal('call1', 'alice-id')).toBeNull();
			return { eventId: '$join' } as any;
		});

		await joinRTCSession(call, alice);

		expect(sdk.sendStateEvent).toHaveBeenCalledTimes(1);
	});

	it('waits for the announcement of a join another instance claimed, announcing no second device', async () => {
		remember(claimedElsewhere());

		const joined = joinRTCSession(call, alice);
		await jest.advanceTimersByTimeAsync(250);
		const { pending: _, ...announced } = claimedElsewhere();
		remember({ ...announced, eventId: '$elsewhere', expiresAt: new Date(SENT_AT + 4 * HOUR) });
		await jest.advanceTimersByTimeAsync(250);

		await expect(joined).resolves.toMatchObject({ deviceId: 'OTHERINSTA', eventId: '$elsewhere' });
		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
	});

	it('fails clearly, announcing nothing, when the join another instance claimed never shows up', async () => {
		remember(claimedElsewhere());

		const failure = joinRTCSession(call, alice).catch((err: unknown) => err);
		await jest.advanceTimersByTimeAsync(ANNOUNCEMENT_CLAIM_MS / 2);

		expect(await failure).toEqual(expect.objectContaining({ message: expect.stringMatching(/being announced elsewhere/) }));

		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
	});

	// An instance that stopped while announcing must not keep its member out of the call.
	it('takes over a claim that lapsed, announcing a device of its own', async () => {
		remember(claimedElsewhere({ expiresAt: new Date(SENT_AT - 1) }));

		const { deviceId } = await joinRTCSession(call, alice);

		expect(deviceId).not.toBe('OTHERINSTA');
		expect(sdk.sendStateEvent).toHaveBeenCalledTimes(1);
		expect(onRecord()).toEqual([expect.objectContaining({ _id: 'membership1', deviceId, eventId: '$join' })]);
	});

	it('takes over a membership that ran out and is still on record', async () => {
		remember(storedMembership({ expiresAt: new Date(SENT_AT - 1), hand: { eventId: '$hand', raisedAt: new Date(SENT_AT - HOUR) } }));

		const membership = await joinRTCSession(call, alice);

		expect(membership.deviceId).not.toBe('ABCDEFGHIJ');
		expect(onRecord()).toHaveLength(1);
		expect(onRecord()[0]).toMatchObject({ deviceId: membership.deviceId, eventId: '$join' });
	});

	it('takes the announcement back when a leave withdrew the claim meanwhile', async () => {
		sdk.sendStateEvent.mockImplementationOnce(async () => {
			store.clear();
			return { eventId: '$join' } as any;
		});

		await expect(joinRTCSession(call, alice)).rejects.toThrow(/claim on conference call1 was withdrawn/);

		const [[, , joinedKey], [, , leftKey, leftContent]] = sdk.sendStateEvent.mock.calls;
		expect(leftKey).toBe(joinedKey);
		expect(leftContent).toEqual({});
		expect(setMemberFederation).not.toHaveBeenCalled();
	});

	it('gives up its claim when the announcement fails, so the next join need not wait for it', async () => {
		sdk.sendStateEvent.mockRejectedValueOnce(new Error('rejected'));

		await expect(joinRTCSession(call, alice)).rejects.toThrow('rejected');
		expect(onRecord()).toEqual([]);

		await expect(joinRTCSession(call, alice)).resolves.toMatchObject({ eventId: '$join' });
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
		remember(storedMembership());

		await expect(joinRTCSession(call, alice)).resolves.toMatchObject({ _id: 'membership1', eventId: '$join' });

		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		expect(memberships.claimLocal).not.toHaveBeenCalled();
		expect(setMemberFederation).toHaveBeenCalledWith(
			'call1',
			'alice-id',
			expect.objectContaining({ livekitIdentity: '@alice:rc.example.com:ABCDEFGHIJ' }),
		);
	});

	it('announces once for joins that arrive together, as a join and a token request do', async () => {
		const [first, second] = await Promise.all([joinRTCSession(call, alice), joinRTCSession(call, alice)]);

		expect(sdk.sendStateEvent).toHaveBeenCalledTimes(1);
		expect(second.livekitIdentity).toBe(first.livekitIdentity);
	});

	it('fails clearly, announcing nothing, while LiveKit is not configured', async () => {
		setMatrixRTCLiveKitIssuer(undefined);

		await expect(joinRTCSession(call, alice)).rejects.toThrow(/LiveKit is not configured/);
		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		expect(onRecord()).toEqual([]);
	});

	it('refuses a conference that is not in a federated room', async () => {
		await expect(joinRTCSession({ ...call, federation: undefined } as IVideoConference, alice)).rejects.toThrow(/not in a federated room/);
		expect(memberships.findOneActiveLocal).not.toHaveBeenCalled();
	});

	describe('refreshing', () => {
		it('leaves a membership alone while it counts for longer than the headroom', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - MEMBERSHIP_REFRESH_HEADROOM_MS - 1);
			remember(storedMembership());

			await joinRTCSession(call, alice);

			expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		});

		it('announces it again before it runs out, from its first announcement and for longer', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - MEMBERSHIP_REFRESH_HEADROOM_MS);
			remember(storedMembership());
			sdk.sendStateEvent.mockResolvedValue({ eventId: '$refresh' } as any);

			const membership = await joinRTCSession(call, alice);

			const [, , stateKey, content] = sdk.sendStateEvent.mock.calls[0];
			expect(stateKey).toBe('_@alice:rc.example.com_ABCDEFGHIJ_m.call');
			expect(content).toMatchObject({ device_id: 'ABCDEFGHIJ', created_ts: SENT_AT, expires: 8 * HOUR });
			expect(membership).toMatchObject({ eventId: '$refresh', expiresAt: new Date(SENT_AT + 8 * HOUR) });
			expect(memberships.updateAnnouncementById).toHaveBeenCalledWith('membership1', 'ABCDEFGHIJ', {
				eventId: '$refresh',
				expiresAt: new Date(SENT_AT + 8 * HOUR),
			});
			expect(onRecord()[0]).toMatchObject({ eventId: '$refresh', expiresAt: new Date(SENT_AT + 8 * HOUR) });
			expect(onRecord()[0]).not.toHaveProperty('refreshingUntil');
		});

		it('leaves the refresh to the instance already refreshing it, keeping the membership it read', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			remember(storedMembership({ refreshingUntil: new Date(SENT_AT + 4 * HOUR + 1000) }));

			await expect(joinRTCSession(call, alice)).resolves.toMatchObject({ eventId: '$join' });

			expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		});

		it('never announces again a membership whose leave is being announced', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			remember(storedMembership({ leavingUntil: new Date(SENT_AT + 4 * HOUR + 1000) }));

			await expect(joinRTCSession(call, alice)).resolves.toMatchObject({ eventId: '$join' });

			expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		});

		it('refreshes one whose refreshing instance is gone', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			remember(storedMembership({ refreshingUntil: new Date(SENT_AT + 4 * HOUR - 2000) }));
			sdk.sendStateEvent.mockResolvedValue({ eventId: '$refresh' } as any);

			await expect(joinRTCSession(call, alice)).resolves.toMatchObject({ eventId: '$refresh' });
		});

		it('leaves the refresh to whoever refreshed the announcement it read first', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			const read = storedMembership();
			remember({ ...read, eventId: '$elsewhere', expiresAt: new Date(SENT_AT + 8 * HOUR) });
			memberships.findOneActiveLocal.mockResolvedValueOnce(read);

			await joinRTCSession(call, alice);

			expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		});

		it('takes the refresh back when the membership was withdrawn meanwhile', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			remember(storedMembership());
			sdk.sendStateEvent.mockImplementationOnce(async () => {
				store.clear();
				return { eventId: '$refresh' } as any;
			});

			await joinRTCSession(call, alice);

			const [, [, , stateKey, content]] = sdk.sendStateEvent.mock.calls;
			expect([stateKey, content]).toEqual(['_@alice:rc.example.com_ABCDEFGHIJ_m.call', {}]);
			expect(onRecord()).toEqual([]);
		});

		it('grows the expiry again on the next refresh, so the content always changes', async () => {
			jest.setSystemTime(SENT_AT + 8 * HOUR - 1000);
			remember(storedMembership({ expiresAt: new Date(SENT_AT + 8 * HOUR) }));

			await joinRTCSession(call, alice);

			expect(sdk.sendStateEvent.mock.calls[0][3]).toMatchObject({ created_ts: SENT_AT, expires: 12 * HOUR });
		});

		// Element Call counts a hand only while the event it reacts to is the member's current membership.
		it('raises a raised hand again on the refreshed membership, and takes back the old one', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			const raisedAt = new Date(SENT_AT + HOUR);
			remember(storedMembership({ hand: { eventId: '$hand', raisedAt } }));
			sdk.sendStateEvent.mockResolvedValue({ eventId: '$refresh' } as any);
			sdk.sendReaction.mockResolvedValue('$hand2');

			const membership = await joinRTCSession(call, alice);

			expect(sdk.sendReaction).toHaveBeenCalledWith('!abc:rc.example.com', '$refresh', '🖐️', '@alice:rc.example.com');
			expect(sdk.redactMessage).toHaveBeenCalledWith('!abc:rc.example.com', '$hand');
			expect(memberships.moveHandById).toHaveBeenCalledWith('membership1', '$hand', { eventId: '$hand2', raisedAt });
			expect(membership.hand).toEqual({ eventId: '$hand2', raisedAt });
			expect(onRecord()[0].hand).toEqual({ eventId: '$hand2', raisedAt });
		});

		it('takes the moved hand back when another instance lowered it meanwhile', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			remember(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT + HOUR) } }));
			sdk.sendStateEvent.mockResolvedValue({ eventId: '$refresh' } as any);
			sdk.sendReaction.mockImplementation(async () => {
				const { hand: _, ...lowered } = onRecord()[0];
				remember(lowered);
				return '$hand2';
			});

			const membership = await joinRTCSession(call, alice);

			expect(sdk.redactMessage).toHaveBeenCalledWith('!abc:rc.example.com', '$hand2');
			expect(sdk.redactMessage).toHaveBeenCalledWith('!abc:rc.example.com', '$hand');
			expect(membership.hand).toBeUndefined();
			expect(onRecord()[0].hand).toBeUndefined();
		});

		it('lowers a hand it could not raise again: readers no longer count it on the old announcement', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			remember(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT + HOUR) } }));
			sdk.sendStateEvent.mockResolvedValue({ eventId: '$refresh' } as any);
			sdk.sendReaction.mockRejectedValue(new Error('rejected'));

			const membership = await joinRTCSession(call, alice);

			expect(membership).toMatchObject({ eventId: '$refresh' });
			expect(membership.hand).toBeUndefined();
			expect(onRecord()[0].hand).toBeUndefined();
		});

		it('keeps the membership that still counts when the refresh fails', async () => {
			jest.setSystemTime(SENT_AT + 4 * HOUR - 1000);
			remember(storedMembership());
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
		remember(storedMembership());
		remember(storedMembership({ _id: 'membership2', deviceId: 'KLMNOPQRST', stateKey: '_@alice:rc.example.com_KLMNOPQRST_m.call' }));

		await leaveRTCSession(call, 'alice-id');

		expect(memberships.findLocalByCallIdAndUid).toHaveBeenCalledWith('call1', 'alice-id');
		expect(sdk.sendStateEvent.mock.calls).toEqual([
			['!abc:rc.example.com', 'org.matrix.msc3401.call.member', '_@alice:rc.example.com_ABCDEFGHIJ_m.call', {}, '@alice:rc.example.com'],
			['!abc:rc.example.com', 'org.matrix.msc3401.call.member', '_@alice:rc.example.com_KLMNOPQRST_m.call', {}, '@alice:rc.example.com'],
		]);
		expect(onRecord()).toEqual([]);
	});

	it('forgets the membership even when the leave cannot be sent: it runs out anyway', async () => {
		remember(storedMembership());
		sdk.sendStateEvent.mockRejectedValue(new Error('unreachable'));

		await expect(leaveRTCSession(call, 'alice-id')).resolves.toBeUndefined();
		expect(onRecord()).toEqual([]);
	});

	it('does nothing for a member this server never announced', async () => {
		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		expect(memberships.removeByIdAndDeviceId).not.toHaveBeenCalled();
	});

	it('withdraws a join still announcing the member, which then takes its announcement back', async () => {
		remember(claimedElsewhere());

		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		expect(onRecord()).toEqual([]);
	});

	it('leaves the leave to the instance announcing it already', async () => {
		remember(storedMembership({ leavingUntil: new Date(Date.now() + ANNOUNCEMENT_CLAIM_MS) }));

		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
		expect(onRecord()).toHaveLength(1);
	});

	it('announces a leave another instance abandoned', async () => {
		remember(storedMembership({ leavingUntil: new Date(Date.now() - 1) }));

		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStateEvent).toHaveBeenCalledTimes(1);
		expect(onRecord()).toEqual([]);
	});

	// A client that asks for its token while hanging up must not announce the member again.
	it('keeps the membership counting until its leave is out', async () => {
		remember(storedMembership({ expiresAt: new Date(Date.now() + HOUR) }));
		let countedDuringLeave: IMatrixRTCMembership | null = null;
		sdk.sendStateEvent.mockImplementationOnce(async () => {
			countedDuringLeave = await memberships.findOneActiveLocal('call1', 'alice-id');
			return { eventId: '$leave' } as any;
		});

		await leaveRTCSession(call, 'alice-id');

		expect(countedDuringLeave).toMatchObject({ _id: 'membership1' });
		expect(onRecord()).toEqual([]);
	});

	it('announces the leave of a claim announced while the leave read it', async () => {
		const claim = claimedElsewhere();
		remember(claim);
		memberships.findLocalByCallIdAndUid.mockReturnValueOnce({ toArray: async () => [{ ...claim }] } as any);
		const { pending: _, ...announced } = claim;
		remember({ ...announced, eventId: '$join' });

		await leaveRTCSession(call, 'alice-id');

		expect(sdk.sendStateEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'org.matrix.msc3401.call.member',
			claim.stateKey,
			{},
			claim.userId,
		);
		expect(onRecord()).toEqual([]);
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
		configureMatrixRTC({ enabled: true });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.sendCustomEvent.mockResolvedValue({ eventId: '$ring' } as any);
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('rings the callee with a plain event, mentioning them and relating to the caller membership', async () => {
		remember(storedMembership());

		await notifyRTCSession(call, alice, [bob], 'ring');

		expect(sdk.sendCustomEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'org.matrix.msc4075.rtc.notification',
			{
				'slot_id': 'm.call#ROOM',
				'm.mentions': { user_ids: ['@bob:remote.example.org'] },
				'notification_type': 'ring',
				'm.relates_to': { rel_type: 'm.reference', event_id: '$join' },
				'sender_ts': SENT_AT,
				'lifetime': 90_000,
				'm.call.intent': 'video',
			},
			'@alice:rc.example.com',
		);
	});

	it('remembers the ring, which a decline relates to', async () => {
		remember(storedMembership());

		await notifyRTCSession(call, alice, [bob], 'ring');

		expect(memberships.setNotificationById).toHaveBeenCalledWith('membership1', { eventId: '$ring', userIds: ['@bob:remote.example.org'] });
	});

	it('cannot ring for a caller who is not announced: the ring would relate to nothing', async () => {
		remember(claimedElsewhere());

		await expect(notifyRTCSession(call, alice, [bob], 'ring')).rejects.toThrow(/no membership/);
		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
	});
});

describe('declineRTCSession', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		configureMatrixRTC({ enabled: true });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
		sdk.sendCustomEvent.mockResolvedValue({ eventId: '$decline' } as any);
	});

	it('turns down the ring that rang the user with a plain event', async () => {
		memberships.findOneRemoteRinging.mockResolvedValue(
			storedMembership({ local: false, notification: { eventId: '$ring', userIds: ['@alice:rc.example.com'] } }),
		);

		await declineRTCSession(call, alice);

		expect(memberships.findOneRemoteRinging).toHaveBeenCalledWith('call1', '@alice:rc.example.com');
		expect(sdk.sendCustomEvent).toHaveBeenCalledWith(
			'!abc:rc.example.com',
			'org.matrix.msc4310.rtc.decline',
			{ 'm.relates_to': { rel_type: 'm.reference', event_id: '$ring' } },
			'@alice:rc.example.com',
		);
	});

	it('sends nothing when no other server rang the user', async () => {
		memberships.findOneRemoteRinging.mockResolvedValue(null);

		await declineRTCSession(call, alice);

		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
	});
});

describe('sendRTCHand', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: SENT_AT, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		configureMatrixRTC({ enabled: true });
		sdk.sendReaction.mockResolvedValue('$hand');
		sdk.redactMessage.mockResolvedValue('$redaction');
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('raises the hand as Element Call does: the hand emoji, annotating the member own membership', async () => {
		remember(storedMembership());

		await sendRTCHand(call, alice, true);

		expect(sdk.sendReaction).toHaveBeenCalledWith('!abc:rc.example.com', '$join', '🖐️', '@alice:rc.example.com');
		expect(memberships.raiseHandById).toHaveBeenCalledWith('membership1', '$join', { eventId: '$hand', raisedAt: new Date(SENT_AT) });
		expect(onRecord()[0].hand).toEqual({ eventId: '$hand', raisedAt: new Date(SENT_AT) });
	});

	it('takes its reaction back when another instance raised the hand meanwhile, keeping that one', async () => {
		remember(storedMembership());
		sdk.sendReaction.mockImplementation(async () => {
			remember({ ...onRecord()[0], hand: { eventId: '$elsewhere', raisedAt: new Date(SENT_AT) } });
			return '$hand';
		});

		await sendRTCHand(call, alice, true);

		expect(sdk.redactMessage).toHaveBeenCalledWith('!abc:rc.example.com', '$hand');
		expect(onRecord()[0].hand?.eventId).toBe('$elsewhere');
	});

	it('lowers it by redacting the reaction that raised it', async () => {
		remember(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT) } }));

		await sendRTCHand(call, alice, false);

		expect(sdk.redactMessage).toHaveBeenCalledWith('!abc:rc.example.com', '$hand');
		expect(memberships.lowerHandById).toHaveBeenCalledWith('membership1', '$hand');
		expect(onRecord()[0].hand).toBeUndefined();
	});

	it('lowers a hand another instance lowered meanwhile without failing', async () => {
		remember(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT) } }));
		memberships.lowerHandById.mockResolvedValueOnce(false);

		await expect(sendRTCHand(call, alice, false)).resolves.toBeUndefined();
	});

	it('sends nothing when the hand already is where it was asked to be', async () => {
		remember(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT) } }));
		await sendRTCHand(call, alice, true);

		remember(storedMembership());
		await sendRTCHand(call, alice, false);

		expect(sdk.sendReaction).not.toHaveBeenCalled();
		expect(sdk.redactMessage).not.toHaveBeenCalled();
	});

	it('cannot raise a hand for a member who is not announced: it would relate to nothing', async () => {
		await expect(sendRTCHand(call, alice, true)).rejects.toThrow('no membership');
		expect(sdk.sendReaction).not.toHaveBeenCalled();
	});
});

describe('sendRTCReaction', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers({ now: SENT_AT, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		configureMatrixRTC({ enabled: true });
	});

	afterEach(() => {
		jest.useRealTimers();
	});

	it('sends the reaction as Element Call does, referencing the member own membership', async () => {
		remember(storedMembership());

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
		jest.useFakeTimers({ now: SENT_AT, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
		configureMatrixRTC({ enabled: false });
		sdk.getConfig.mockReturnValue('rc.example.com' as any);
	});

	afterEach(() => {
		jest.useRealTimers();
		configureMatrixRTC({ enabled: true });
	});

	it('announces no member', async () => {
		await expect(joinRTCSession(call, alice)).rejects.toThrow('disabled');

		expect(memberships.findOneActiveLocal).not.toHaveBeenCalled();
		expect(sdk.sendStateEvent).not.toHaveBeenCalled();
	});

	it('rings nobody on other servers', async () => {
		remember(storedMembership());

		await expect(notifyRTCSession(call, alice, [], 'ring')).rejects.toThrow('disabled');

		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
	});

	it('raises no hand and sends no reaction', async () => {
		remember(storedMembership());

		await expect(sendRTCHand(call, alice, true)).rejects.toThrow('disabled');
		await expect(sendRTCReaction(call, alice, '🎉')).rejects.toThrow('disabled');

		expect(sdk.sendReaction).not.toHaveBeenCalled();
		expect(sdk.sendCustomEvent).not.toHaveBeenCalled();
	});

	it('still lowers a raised hand, so the other servers stop showing it', async () => {
		remember(storedMembership({ hand: { eventId: '$hand', raisedAt: new Date(SENT_AT) } }));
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
