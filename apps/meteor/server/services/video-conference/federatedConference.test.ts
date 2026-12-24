import { afterEach, before, beforeEach, describe, it } from 'node:test';

import type { IMatrixRTCMembership, IVideoConferenceUser, VideoConference } from '@rocket.chat/core-typings';
import { VideoConferenceStatus } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { EMPTY_CALL_GRACE_MS } from '../../../lib/videoConference/constants';
import { PRESENCE_LEASE_MS } from '../../../lib/videoConference/presence';
import {
	buildDirectCall,
	buildGroupCall,
	buildMember,
	cloneFixture,
	commonServiceStubs,
	createService,
	providerCapabilities,
	resetAll,
	settingValues,
	conditionalWritesOn,
} from './testHarness';

/**
 * A conference in a federated room mirrors the room's MatrixRTC session: it exists while anyone is in the session,
 * on whichever server they are, and its roster follows the memberships other servers announce.
 */

const session = { mrid: '!abc:remote.example.org', slotId: 'm.call#ROOM' };
const NOW = new Date('2026-10-07T12:00:00.000Z');

const federatedRoom = {
	_id: 'room1',
	t: 'c',
	name: 'room',
	fname: 'room:remote.example.org',
	federated: true,
	federation: { version: 1, mrid: session.mrid, origin: 'remote.example.org' },
};

let fixture: VideoConference | null;

/** The conference on record, which a test sets up before anything writes to it. */
const conference = (): VideoConference => {
	if (!fixture) {
		throw new Error('no conference on record');
	}
	return fixture;
};

/** A member of the conference on record, which a test puts there before anything changes them. */
const memberOnRecord = (uid: string): IVideoConferenceUser => {
	const found = conference().users.find(({ _id }) => _id === uid);
	if (!found) {
		throw new Error(`${uid} is not on record`);
	}
	return found;
};
let room: Record<string, unknown>;

const remoteMembership = (overrides: Partial<IMatrixRTCMembership> = {}): IMatrixRTCMembership => ({
	_id: 'membership-bob',
	_updatedAt: NOW,
	rid: 'room1',
	mrid: session.mrid,
	slotId: session.slotId,
	mode: 'compatibility',
	userId: '@bob:remote.example.org',
	uid: 'bob',
	local: false,
	deviceId: 'DEVICEB',
	memberId: '@bob:remote.example.org:DEVICEB',
	stateKey: '_@bob:remote.example.org_DEVICEB_m.call',
	eventId: '$member',
	transport: { type: 'livekit', serviceUrl: 'https://remote.example.org/livekit/jwt' },
	serverName: 'remote.example.org',
	livekitIdentity: '@bob:remote.example.org:DEVICEB',
	livekitIdentityAliases: [],
	joinedAt: new Date(NOW.getTime() - 60_000),
	expiresAt: new Date(NOW.getTime() + 3_600_000),
	...overrides,
});

const bobFederation = {
	serverName: 'remote.example.org',
	transport: 'https://remote.example.org/livekit/jwt',
	livekitIdentity: '@bob:remote.example.org:DEVICEB',
	livekitIdentityAliases: [],
	local: false,
};

let memberships: IMatrixRTCMembership[] = [];

const createGroupOnRecord = async (data: Partial<VideoConference>) => {
	fixture = buildGroupCall([], { ...data, _id: 'new-call' } as any);
	return 'new-call';
};

const VideoConferenceModelMock = {
	findOneActiveByFederationSession: sinon.stub().callsFake(async () => (fixture && !fixture.endedAt ? cloneFixture(fixture) : null)),
	findOneById: sinon.stub().callsFake(async () => (fixture ? cloneFixture(fixture) : null)),
	createGroup: sinon.stub().callsFake(createGroupOnRecord),
	setEndedStatusOfEndedByFederationSession: sinon.stub().resolves(false),
	createDirect: sinon.stub().callsFake(async (data: Partial<VideoConference>) => {
		fixture = buildDirectCall([], { ...data, _id: 'new-call', status: VideoConferenceStatus.CALLING, ringing: true } as any);
		return 'new-call';
	}),
	setStatusById: sinon.stub().callsFake(async (_callId: string, status: VideoConferenceStatus) => {
		conference().status = status;
	}),
	setMessageById: sinon.stub().resolves(),
	setDataById: sinon.stub().callsFake(async (_callId: string, data: Partial<VideoConference>) => {
		Object.assign(conference(), data);
	}),
	setRingingById: sinon.stub().resolves(),
	setUsersRingingById: sinon.stub().callsFake(async (_callId: string, uids: string[], ringingAt = new Date()) => {
		conference()
			.users.filter(({ _id }) => uids.includes(_id))
			.forEach((user) => Object.assign(user, { ringingAt }));
	}),
	setUserDeclinedById: sinon.stub().callsFake(async (_callId: string, uid: string) => {
		Object.assign(memberOnRecord(uid), { declined: true });
	}),
	addMemberById: sinon.stub().callsFake(async (_callId: string, user: IVideoConferenceUser) => {
		if (!conference().users.some(({ _id }) => _id === user._id)) {
			conference().users.push({ ...user, joined: false });
		}
	}),
	setUserJoinedById: sinon
		.stub()
		.callsFake(async (_callId: string, uid: string, joinedAt: Date, federation?: IVideoConferenceUser['federation']) => {
			const member = memberOnRecord(uid);
			Object.assign(member, { joined: true, joinedAt, lastSeenAt: joinedAt, leftAt: undefined, ...(federation && { federation }) });
		}),
	setUserLeftById: sinon.stub().callsFake(async (_callId: string, uid: string, leftAt: Date) => {
		Object.assign(memberOnRecord(uid), { leftAt });
	}),
	setMemberFederationById: sinon.stub().callsFake(async (_callId: string, uid: string, federation: IVideoConferenceUser['federation']) => {
		const member = fixture?.users.find(({ _id }) => _id === uid);
		if (!member || JSON.stringify(member.federation) === JSON.stringify(federation)) {
			return { modifiedCount: 0 };
		}
		member.federation = federation;
		return { modifiedCount: 1 };
	}),
	find: sinon.stub().returns({ toArray: async () => [] }),
	findActiveWithMembers: sinon.stub().callsFake(() => ({
		async *[Symbol.asyncIterator]() {
			yield cloneFixture(conference());
		},
	})),
	findActiveFederated: sinon.stub().callsFake(() => ({
		async *[Symbol.asyncIterator]() {
			if (fixture && !fixture.endedAt && fixture.federation) {
				yield cloneFixture(fixture);
			}
		},
	})),
};
const ConditionalWritesMock = conditionalWritesOn(VideoConferenceModelMock);
Object.assign(VideoConferenceModelMock, ConditionalWritesMock);

const MatrixRTCMembershipsMock = {
	findActiveBySession: sinon.stub().callsFake(() => ({ toArray: async () => memberships })),
	attachSessionToCall: sinon.stub().resolves(),
	findExpired: sinon.stub().callsFake(() => ({ toArray: async () => memberships.filter(({ expiresAt }) => expiresAt <= NOW) })),
	removeExpiredByIds: sinon.stub().callsFake(async (ids: string[], now: Date) => {
		memberships = memberships.filter(({ _id, expiresAt }) => !ids.includes(_id) || expiresAt > now);
	}),
	findLocalByCallId: sinon.stub().returns({ toArray: async () => [] }),
	upsertRemote: sinon.stub().callsFake(async (membership: IMatrixRTCMembership) => {
		memberships = [...memberships.filter(({ memberId }) => memberId !== membership.memberId), { ...membership, local: false }];
	}),
	removeByIds: sinon.stub().callsFake(async (ids: string[]) => {
		memberships = memberships.filter(({ _id }) => !ids.includes(_id));
	}),
	findOneActiveRemoteBySession: sinon
		.stub()
		.callsFake(
			async (mrid: string, slotId: string, now = new Date()) =>
				memberships.find(
					(membership) => !membership.local && membership.mrid === mrid && membership.slotId === slotId && membership.expiresAt > now,
				) ?? null,
		),
};

const findOneActiveRemote = async (mrid: string, slotId: string, now = new Date()) =>
	memberships.find(
		(membership) => !membership.local && membership.mrid === mrid && membership.slotId === slotId && membership.expiresAt > now,
	) ?? null;

const activeFederated = () => ({
	async *[Symbol.asyncIterator]() {
		if (fixture && !fixture.endedAt && fixture.federation) {
			yield cloneFixture(fixture);
		}
	},
});

const users: Record<string, unknown> = {
	alice: { _id: 'alice', username: 'alice', name: 'Alice', avatarETag: null },
	dave: { _id: 'dave', username: 'dave', name: 'Dave', avatarETag: null },
	bob: {
		_id: 'bob',
		username: '@bob:remote.example.org',
		name: '@bob:remote.example.org',
		avatarETag: null,
		federated: true,
		federation: { version: 1, mui: '@bob:remote.example.org', origin: 'remote.example.org' },
	},
	carol: {
		_id: 'carol',
		username: '@carol:remote.example.org',
		name: '@carol:remote.example.org',
		avatarETag: null,
		federated: true,
		federation: { version: 1, mui: '@carol:remote.example.org', origin: 'remote.example.org' },
	},
};

const UsersMock = {
	findOneById: sinon.stub().callsFake(async (uid: string) => users[uid] ?? null),
	find: sinon.stub().callsFake((query: { _id: { $in: string[] } }) => ({
		toArray: async () => query._id.$in.map((uid) => users[uid]).filter(Boolean),
	})),
	findByIds: sinon.stub().callsFake((uids: string[]) => ({
		toArray: async () => uids.map((uid) => users[uid]).filter(Boolean),
	})),
};

const FederationMatrixMock = {
	joinRTCSession: sinon.stub().resolves(),
	leaveRTCSession: sinon.stub().resolves(),
	notifyRTCSession: sinon.stub().resolves(),
	declineRTCSession: sinon.stub().resolves(),
	closeRTCMediaRoom: sinon.stub().resolves(),
};

const sendMessageStub = sinon.stub().resolves({ _id: 'msg1' });
const broadcastStub = sinon.stub().resolves();

/** Everyone is joined to the room, unless a test says otherwise. */
const SubscriptionsCountMock = sinon.stub().resolves(1);

let VideoConfService: ReturnType<typeof createService>;

let activeProvider = 'livekit';

const conferenceUpdates = () => broadcastStub.args.filter(([channel]) => channel === 'video-conference.updated');
const member = (uid: string) => fixture?.users.find(({ _id }) => _id === uid);

describe('VideoConfService: conferences in federated rooms', () => {
	before(() => {
		VideoConfService = createService({
			broadcast: broadcastStub,
			models: {
				Users: UsersMock,
				VideoConference: VideoConferenceModelMock,
				MatrixRTCMemberships: MatrixRTCMembershipsMock,
				Rooms: { findOneById: sinon.stub().callsFake(async () => room) },
				Subscriptions: {
					findByRoomId: sinon.stub().returns({ toArray: async () => [] }),
					countByRoomIdAndUserId: SubscriptionsCountMock,
					findByRoomIdAndNotUserId: sinon.stub().returns({ toArray: async () => [], forEach: async () => undefined }),
				},
			},
			services: {
				FederationMatrix: FederationMatrixMock,
				Presence: { setActiveState: sinon.stub().resolves(), endActiveState: sinon.stub().resolves() },
			},
			overrides: {
				'../../lib/messages/sendMessage': { sendMessage: sendMessageStub },
				'../../lib/videoConfProviders': {
					videoConfProviders: {
						...commonServiceStubs['../../lib/videoConfProviders'].videoConfProviders,
						hasAnyProvider: () => true,
						getActiveProvider: () => activeProvider,
						getProviderCapabilities: () => providerCapabilities.current,
					},
				},
				'../../lib/videoConfTypes': {
					videoConfTypes: { isCallManagedByApp: () => false, getTypeForRoom: async () => ({ type: 'videoconference' }) },
				},
			},
		});
	});

	let service: any;
	let clock: sinon.SinonFakeTimers;

	beforeEach(() => {
		clock = sinon.useFakeTimers({ now: NOW, toFake: ['Date', 'setTimeout'] });
		service = new VideoConfService();
		fixture = null;
		room = { ...federatedRoom };
		memberships = [];
		activeProvider = 'livekit';
		providerCapabilities.current = { embedded: true };
		settingValues.Federation_Service_MatrixRTC_Enabled = true;
		SubscriptionsCountMock.reset();
		SubscriptionsCountMock.resolves(1);
		resetAll(
			...Object.values(VideoConferenceModelMock),
			...Object.values(MatrixRTCMembershipsMock),
			...Object.values(FederationMatrixMock),
			UsersMock.find,
			UsersMock.findByIds,
			sendMessageStub,
			broadcastStub,
		);
	});

	afterEach(() => {
		clock.restore();
		providerCapabilities.current = undefined;
		delete settingValues.Federation_Service_MatrixRTC_Enabled;
	});

	describe('starting a call', () => {
		it('mirrors the room session in the new conference', async () => {
			await service.start('alice', 'room1', { title: 'Standup' });

			expect(VideoConferenceModelMock.createGroup.calledOnce).to.be.true;
			expect(VideoConferenceModelMock.createGroup.firstCall.args[0]).to.deep.include({ federation: session, providerName: 'livekit' });
		});

		it('joins the conference already mirroring the session instead of starting a second one', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'bob', federation: bobFederation })], {
				_id: 'running',
				providerName: 'livekit',
				federation: session,
			});

			await expect(service.start('alice', 'room1', {})).to.eventually.deep.equal({
				type: 'videoconference',
				callId: 'running',
				rid: 'room1',
			});
			expect(VideoConferenceModelMock.createGroup.called).to.be.false;
		});

		it('starts one conference for two starts that arrive together', async () => {
			await Promise.all([service.start('alice', 'room1', {}), service.start('alice', 'room1', {})]);

			expect(VideoConferenceModelMock.createGroup.calledOnce).to.be.true;
		});

		it('refuses someone not joined to the room, starting nothing', async () => {
			SubscriptionsCountMock.resolves(0);

			await expect(service.start('alice', 'room1', {})).to.be.rejectedWith('error-videoconf-federation-non-member');

			expect(SubscriptionsCountMock.calledWith('room1', 'alice')).to.be.true;
			expect(VideoConferenceModelMock.createGroup.called).to.be.false;
		});

		it('refuses while federated calls are off', async () => {
			settingValues.Federation_Service_MatrixRTC_Enabled = false;

			await expect(service.start('alice', 'room1', {})).to.be.rejectedWith('error-videoconf-federation-disabled');
		});

		it('refuses a provider other than the embedded LiveKit', async () => {
			activeProvider = 'jitsi';

			await expect(service.start('alice', 'room1', {})).to.be.rejectedWith('error-videoconf-federation-requires-livekit');
		});

		it('leaves calls in other rooms as they were', async () => {
			room = { _id: 'room1', t: 'c', name: 'room' };

			await service.start('alice', 'room1', {});

			expect(VideoConferenceModelMock.createGroup.firstCall.args[0]).to.not.have.property('federation');
		});
	});

	describe('another instance starting the session conference at the same time', () => {
		const duplicateKey = () => Object.assign(new Error('E11000 duplicate key error'), { code: 11000 });

		/** The other instance's conference lands just before this one's, which the database then refuses. */
		const losingTheRace = async () => {
			fixture = buildGroupCall([], { _id: 'other-instance', providerName: 'livekit', federation: session } as any);
			throw duplicateKey();
		};

		afterEach(() => {
			VideoConferenceModelMock.createGroup.callsFake(createGroupOnRecord);
			VideoConferenceModelMock.setEndedStatusOfEndedByFederationSession.resolves(false);
		});

		it('joins the conference the other instance started', async () => {
			VideoConferenceModelMock.createGroup.callsFake(losingTheRace);

			await expect(service.start('alice', 'room1', {})).to.eventually.deep.equal({
				type: 'videoconference',
				callId: 'other-instance',
				rid: 'room1',
			});
			expect(sendMessageStub.called).to.be.false;
		});

		it('takes a member of another server into the conference the other instance started, sending no call message of its own', async () => {
			memberships = [remoteMembership()];
			VideoConferenceModelMock.createGroup.callsFake(losingTheRace);

			await expect(service.syncFederatedSession('room1', session)).to.eventually.equal('other-instance');

			expect(sendMessageStub.called).to.be.false;
			expect(MatrixRTCMembershipsMock.attachSessionToCall.calledWith(session.mrid, session.slotId, 'other-instance')).to.be.true;
			expect(member('bob')).to.deep.include({ joined: true, federation: bobFederation });
		});

		it('starts the conference once an ended one that kept a running status gives the session up', async () => {
			VideoConferenceModelMock.createGroup.onFirstCall().rejects(duplicateKey());
			VideoConferenceModelMock.setEndedStatusOfEndedByFederationSession.resolves(true);

			try {
				await expect(service.start('alice', 'room1', {})).to.eventually.include({ callId: 'new-call' });
			} finally {
				VideoConferenceModelMock.createGroup.resetBehavior();
			}

			expect(VideoConferenceModelMock.setEndedStatusOfEndedByFederationSession.calledOnceWith(session.mrid, session.slotId)).to.be.true;
			expect(VideoConferenceModelMock.createGroup.calledTwice).to.be.true;
		});

		it('joins the conference a third instance started while an ended one was giving the session up', async () => {
			VideoConferenceModelMock.createGroup.onFirstCall().rejects(duplicateKey());
			VideoConferenceModelMock.createGroup.onSecondCall().callsFake(losingTheRace);
			VideoConferenceModelMock.setEndedStatusOfEndedByFederationSession.resolves(true);

			try {
				await expect(service.start('alice', 'room1', {})).to.eventually.include({ callId: 'other-instance' });
			} finally {
				VideoConferenceModelMock.createGroup.resetBehavior();
			}
		});

		it('fails a start on any other error, without looking for another conference', async () => {
			VideoConferenceModelMock.createGroup.rejects(new Error('database down'));

			await expect(service.start('alice', 'room1', {})).to.be.rejectedWith('database down');

			expect(VideoConferenceModelMock.findOneActiveByFederationSession.calledOnce).to.be.true;
			expect(VideoConferenceModelMock.setEndedStatusOfEndedByFederationSession.called).to.be.false;
		});
	});

	describe('a member of another server joining the session', () => {
		it('starts a conference for them when none is running, with the usual call message', async () => {
			memberships = [remoteMembership()];

			await expect(service.syncFederatedSession('room1', session)).to.eventually.equal('new-call');

			expect(VideoConferenceModelMock.createGroup.firstCall.args[0]).to.deep.include({
				federation: session,
				providerName: 'livekit',
				title: 'room:remote.example.org',
				createdBy: { _id: 'bob', name: '@bob:remote.example.org', username: '@bob:remote.example.org' },
			});
			expect(sendMessageStub.calledOnce).to.be.true;
			expect(sendMessageStub.firstCall.args[0]).to.include({ _id: 'bob' });
			// Present and marked as another server's in the same write, never one without the other.
			expect(VideoConferenceModelMock.setUserJoinedById.calledWith('new-call', 'bob', sinon.match.date, bobFederation)).to.be.true;
			expect(VideoConferenceModelMock.setMessageById.calledWith('new-call', 'started', 'msg1')).to.be.true;
			expect(MatrixRTCMembershipsMock.attachSessionToCall.calledWith(session.mrid, session.slotId, 'new-call')).to.be.true;
		});

		it('starts a direct call, already under way, in a direct message between two people', async () => {
			room = { ...federatedRoom, t: 'd', uids: ['alice', 'bob'] };
			memberships = [remoteMembership()];

			await service.syncFederatedSession('room1', session);

			expect(VideoConferenceModelMock.createDirect.calledOnce).to.be.true;
			expect(VideoConferenceModelMock.createDirect.firstCall.args[0]).to.deep.include({ federation: session });
			expect(fixture?.status).to.equal(VideoConferenceStatus.STARTED);
		});

		it('is started by whoever joined the session first', async () => {
			memberships = [remoteMembership({ _id: 'm-carol', uid: 'carol', joinedAt: new Date(NOW.getTime() - 1000) }), remoteMembership()];

			await service.syncFederatedSession('room1', session);

			expect(VideoConferenceModelMock.createGroup.firstCall.args[0].createdBy).to.include({ _id: 'bob' });
		});

		it('puts them on the roster, with where they publish, and tells the conference clients', async () => {
			memberships = [remoteMembership()];

			await service.syncFederatedSession('room1', session);

			expect(member('bob')).to.deep.include({ joined: true, joinedAt: NOW, federation: bobFederation });
			expect(member('bob')?.leftAt).to.be.undefined;
			expect(conferenceUpdates()).to.not.be.empty;
		});

		it('starts nothing while federated calls are off', async () => {
			settingValues.Federation_Service_MatrixRTC_Enabled = false;
			memberships = [remoteMembership()];

			await expect(service.syncFederatedSession('room1', session)).to.eventually.be.undefined;
			expect(VideoConferenceModelMock.createGroup.called).to.be.false;
		});

		it('starts nothing for a session nobody else is in', async () => {
			memberships = [remoteMembership({ local: true, uid: 'alice' })];

			await expect(service.syncFederatedSession('room1', session)).to.eventually.be.undefined;
			expect(VideoConferenceModelMock.createGroup.called).to.be.false;
		});
	});

	describe('a running conference', () => {
		beforeEach(() => {
			fixture = buildGroupCall(
				[buildMember({ _id: 'alice', federation: { serverName: 'rc.example.com', transport: 't', livekitIdentity: 'a', local: true } })],
				{ providerName: 'livekit', federation: session },
			);
		});

		it('shows a member on one roster entry, from their latest device', async () => {
			memberships = [
				remoteMembership(),
				remoteMembership({ _id: 'second-device', deviceId: 'DEVICEC', livekitIdentity: '@bob:remote.example.org:DEVICEC', joinedAt: NOW }),
			];

			await service.syncFederatedSession('room1', session);

			expect(conference().users.filter(({ _id }) => _id === 'bob')).to.have.lengthOf(1);
			expect(member('bob')?.federation?.livekitIdentity).to.equal('@bob:remote.example.org:DEVICEC');
		});

		it('says nothing when nothing changed', async () => {
			memberships = [remoteMembership()];
			await service.syncFederatedSession('room1', session);
			broadcastStub.resetHistory();

			await service.syncFederatedSession('room1', session);

			expect(conferenceUpdates()).to.be.empty;
		});

		it('leaves a member out once none of their memberships counts, keeping where they published', async () => {
			memberships = [remoteMembership()];
			await service.syncFederatedSession('room1', session);
			memberships = [];
			broadcastStub.resetHistory();

			await service.syncFederatedSession('room1', session);

			expect(member('bob')).to.deep.include({ leftAt: NOW, federation: bobFederation });
			expect(conferenceUpdates()).to.not.be.empty;
		});

		it('never takes this server own members off the roster: their leases do that', async () => {
			memberships = [];

			await service.syncFederatedSession('room1', session);

			expect(member('alice')?.leftAt).to.be.undefined;
		});

		it('ends once the last member of any server is gone, after the usual grace', async () => {
			conference().users = [];
			memberships = [remoteMembership()];
			await service.syncFederatedSession('room1', session);
			memberships = [];

			await service.syncFederatedSession('room1', session);
			expect(conference().endedAt).to.be.undefined;

			await clock.tickAsync(EMPTY_CALL_GRACE_MS);

			expect(conference().status).to.equal(VideoConferenceStatus.ENDED);
		});

		it('keeps a conference going when a member of another server arrives while the sweep withdraws the last one here', async () => {
			fixture = buildGroupCall(
				[
					buildMember({
						_id: 'alice',
						lastSeenAt: new Date(NOW.getTime() - PRESENCE_LEASE_MS - 1000),
						federation: { ...bobFederation, serverName: 'rc.example.com', local: true },
					}),
				],
				{ providerName: 'livekit', federation: session },
			);
			FederationMatrixMock.leaveRTCSession.callsFake(async () => {
				conference().users.push(buildMember({ _id: 'bob', federation: bobFederation }));
			});

			await service.expirePresenceLeases(NOW);

			expect(conference().status).to.not.equal(VideoConferenceStatus.ENDED);
			FederationMatrixMock.leaveRTCSession.resolves();
		});

		it('withdraws a member whose lease ran out even when their roster entry never recorded the announcement', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'alice', lastSeenAt: new Date(NOW.getTime() - PRESENCE_LEASE_MS - 1000) })], {
				providerName: 'livekit',
				federation: session,
			});

			await service.expirePresenceLeases(NOW);

			expect(FederationMatrixMock.leaveRTCSession.calledWith(sinon.match.any, 'alice')).to.be.true;
		});

		// Bob's membership is on record but not yet on the roster: his sync waits for the sweep's turn in the session.
		it('keeps a member of another server who arrives while the sweep decides whether to end the conference', async () => {
			fixture = buildGroupCall(
				[
					buildMember({
						_id: 'alice',
						lastSeenAt: new Date(NOW.getTime() - PRESENCE_LEASE_MS - 1000),
						federation: { ...bobFederation, serverName: 'rc.example.com', local: true },
					}),
				],
				{ providerName: 'livekit', federation: session },
			);
			const originalId = fixture._id;
			memberships = [remoteMembership()];
			let arrival: Promise<unknown> | undefined;
			VideoConferenceModelMock.findOneById.callsFake(async (_callId: string, options?: { projection?: Record<string, 1> }) => {
				const snapshot = fixture ? cloneFixture(fixture) : null;
				// Bob's arrival is under way while the roster that decides the ending is read.
				if (!options?.projection && !arrival) {
					arrival = service.syncFederatedSession('room1', session);
					await new Promise((resolve) => setImmediate(resolve));
					await new Promise((resolve) => setImmediate(resolve));
				}
				return snapshot;
			});

			try {
				await service.expirePresenceLeases(NOW);
				await arrival;
			} finally {
				VideoConferenceModelMock.findOneById.callsFake(async () => (fixture ? cloneFixture(fixture) : null));
			}

			const ended = VideoConferenceModelMock.setDataById.args.filter(([, data]) => 'endedAt' in data);
			expect(ended).to.deep.equal([]);
			expect(VideoConferenceModelMock.createGroup.called).to.be.false;
			expect(VideoConferenceModelMock.setUserJoinedById.calledWith(originalId, 'bob')).to.be.true;
		});

		// Bob's membership arrives just after the sweep looked for one, while it is ending the conference.
		it('records what another server announces in the conference own turn, so an ending under way never contradicts it', async () => {
			fixture = buildGroupCall(
				[
					buildMember({
						_id: 'alice',
						lastSeenAt: new Date(NOW.getTime() - PRESENCE_LEASE_MS - 1000),
						federation: { ...bobFederation, serverName: 'rc.example.com', local: true },
					}),
				],
				{ providerName: 'livekit', federation: session },
			);
			const { _id: originalId } = fixture;
			const { _id, _updatedAt, local, ...announced } = remoteMembership();
			let arrival: Promise<unknown> | undefined;
			MatrixRTCMembershipsMock.findOneActiveRemoteBySession.callsFake(async (...args: [string, string, Date?]) => {
				arrival ??= service.syncFederatedSession('room1', session, { memberships: [announced], goneIds: [] });
				await new Promise((resolve) => setImmediate(resolve));
				await new Promise((resolve) => setImmediate(resolve));
				return findOneActiveRemote(...args);
			});

			try {
				await service.expirePresenceLeases(NOW);
				await arrival;
			} finally {
				MatrixRTCMembershipsMock.findOneActiveRemoteBySession.callsFake(findOneActiveRemote);
			}

			// The ending decided on what was on record; Bob arrived after it, in a conference of his own.
			expect(ConditionalWritesMock.setEndedIfEmptyById.calledWith(originalId)).to.be.true;
			expect(MatrixRTCMembershipsMock.upsertRemote.calledAfter(ConditionalWritesMock.setEndedIfEmptyById)).to.be.true;
			expect(VideoConferenceModelMock.setUserJoinedById.calledWith(originalId, 'bob')).to.be.false;
		});

		it('keeps members of other servers out of the lease sweep: their own server renews them', async () => {
			memberships = [remoteMembership()];
			await service.syncFederatedSession('room1', session);
			await clock.tickAsync(PRESENCE_LEASE_MS * 2);
			memberOnRecord('alice').lastSeenAt = new Date();

			await service.expirePresenceLeases(new Date());

			expect(member('bob')?.leftAt).to.be.undefined;
		});
	});

	describe('conferences everyone left', () => {
		const leftBy = (leftAt: Date) =>
			buildGroupCall([buildMember({ _id: 'alice', leftAt, federation: { ...bobFederation, serverName: 'rc.example.com', local: true } })], {
				providerName: 'livekit',
				federation: session,
			});

		// The ending was due a grace period after the last departure, and went with the process that would have run it.
		it('ends one whose last member left over the grace period ago', async () => {
			fixture = leftBy(new Date(NOW.getTime() - EMPTY_CALL_GRACE_MS - 1));

			await service.endAbandonedFederatedCalls(NOW);

			expect(conference().status).to.equal(VideoConferenceStatus.ENDED);
		});

		it('leaves one whose last member left within the grace period, for its own ending', async () => {
			fixture = leftBy(new Date(NOW.getTime() - EMPTY_CALL_GRACE_MS + 1000));

			await service.endAbandonedFederatedCalls(NOW);

			expect(conference().endedAt).to.be.undefined;
		});

		// The sweep reads every conference first; one whose member came back and left again meanwhile waits its own grace.
		it('leaves one whose member came back and left again since the sweep read it', async () => {
			fixture = leftBy(new Date(NOW.getTime() - EMPTY_CALL_GRACE_MS - 1));
			const read = cloneFixture(fixture);
			VideoConferenceModelMock.findActiveFederated.callsFake(() => ({
				async *[Symbol.asyncIterator]() {
					yield read;
				},
			}));
			conference().users[0].leftAt = new Date(NOW.getTime() - 1000);

			try {
				await service.endAbandonedFederatedCalls(NOW);
			} finally {
				VideoConferenceModelMock.findActiveFederated.callsFake(activeFederated);
			}

			expect(conference().endedAt).to.be.undefined;
		});

		it('leaves one a member of another server is still in the session of', async () => {
			fixture = leftBy(new Date(NOW.getTime() - EMPTY_CALL_GRACE_MS - 1));
			memberships = [remoteMembership()];

			await service.endAbandonedFederatedCalls(NOW);

			expect(conference().endedAt).to.be.undefined;
		});

		it('leaves one nobody has left yet, such as one whose caller is still on the way in', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'alice', joined: false })], { providerName: 'livekit', federation: session });

			await service.endAbandonedFederatedCalls(NOW);

			expect(conference().endedAt).to.be.undefined;
		});
	});

	// Every conference of a session meets in the same SFU room, so a token for one that ended must not reach the next.
	describe('the media room', () => {
		const settle = async () => {
			for (let i = 0; i < 5; i++) {
				await new Promise((resolve) => setImmediate(resolve));
			}
		};

		beforeEach(() => {
			fixture = buildGroupCall(
				[
					buildMember({
						_id: 'alice',
						leftAt: new Date(NOW.getTime() - EMPTY_CALL_GRACE_MS - 1),
						federation: { ...bobFederation, local: true },
					}),
				],
				{ providerName: 'livekit', federation: session },
			);
		});

		it('is closed once the conference ends', async () => {
			await service.endAbandonedFederatedCalls(NOW);
			await settle();

			expect(conference().status).to.equal(VideoConferenceStatus.ENDED);
			expect(FederationMatrixMock.closeRTCMediaRoom.calledOnceWith(session)).to.be.true;
		});

		it('is left open when the next conference of the session holds it by then', async () => {
			const next = buildGroupCall([buildMember({ _id: 'dave' })], {
				_id: 'next-call',
				providerName: 'livekit',
				federation: session,
			} as any);
			// The next conference starts as soon as this one has ended, before the room gets its turn to close.
			VideoConferenceModelMock.setDataById.callsFake(async (_callId: string, data: Partial<VideoConference>) => {
				Object.assign(conference(), data);
				if (data.endedAt) {
					fixture = next;
				}
			});

			try {
				await service.endAbandonedFederatedCalls(NOW);
				await settle();
			} finally {
				VideoConferenceModelMock.setDataById.callsFake(async (_callId: string, data: Partial<VideoConference>) => {
					Object.assign(conference(), data);
				});
			}

			expect(FederationMatrixMock.closeRTCMediaRoom.called).to.be.false;
		});

		it('never holds up the ending when it cannot be closed', async () => {
			FederationMatrixMock.closeRTCMediaRoom.rejects(new Error('LiveKit is down'));

			try {
				await service.endAbandonedFederatedCalls(NOW);
				await settle();
			} finally {
				FederationMatrixMock.closeRTCMediaRoom.resolves();
			}

			expect(conference().status).to.equal(VideoConferenceStatus.ENDED);
			expect(FederationMatrixMock.closeRTCMediaRoom.calledOnce).to.be.true;
		});
	});

	describe('memberships running out', () => {
		it('forgets them and lets each session they were in follow, once', async () => {
			fixture = buildGroupCall([], { providerName: 'livekit', federation: session });
			memberships = [
				remoteMembership({ expiresAt: NOW }),
				remoteMembership({ _id: 'm-carol', uid: 'carol', expiresAt: new Date(NOW.getTime() - 1) }),
				remoteMembership({ _id: 'still-counts', uid: 'carol' }),
			];

			await service.expireFederatedMemberships(NOW);

			expect(MatrixRTCMembershipsMock.removeExpiredByIds.calledOnceWith(['membership-bob', 'm-carol'], NOW)).to.be.true;
			expect(MatrixRTCMembershipsMock.findActiveBySession.calledOnce).to.be.true;
			expect(memberships.map(({ _id }) => _id)).to.deep.equal(['still-counts']);
		});

		it('keeps them on record when their session could not follow, so the next sweep tries again', async () => {
			fixture = buildGroupCall([], { providerName: 'livekit', federation: session });
			memberships = [remoteMembership({ expiresAt: NOW })];
			MatrixRTCMembershipsMock.attachSessionToCall.rejects(new Error('database down'));

			await service.expireFederatedMemberships(NOW);
			expect(MatrixRTCMembershipsMock.removeExpiredByIds.called).to.be.false;

			MatrixRTCMembershipsMock.attachSessionToCall.resolves();
			await service.expireFederatedMemberships(NOW);
			expect(MatrixRTCMembershipsMock.removeExpiredByIds.calledOnceWith(['membership-bob'], NOW)).to.be.true;
		});

		it('does nothing when none ran out', async () => {
			memberships = [remoteMembership()];

			await service.expireFederatedMemberships(NOW);

			expect(MatrixRTCMembershipsMock.removeExpiredByIds.called).to.be.false;
		});
	});

	describe('ringing across servers', () => {
		const rings = () => broadcastStub.args.filter(([channel, payload]) => channel === 'user.video-conference' && payload.action === 'ring');

		it('rings the callee of a direct call on their own server when the caller arrives, after announcing the caller', async () => {
			room = { ...federatedRoom, t: 'd', uids: ['alice', 'bob'] };
			fixture = buildDirectCall([buildMember({ _id: 'bob', username: '@bob:remote.example.org', joined: false, joinedAt: undefined })], {
				providerName: 'livekit',
				status: VideoConferenceStatus.CALLING,
				createdBy: { _id: 'alice', username: 'alice', name: 'Alice' },
				federation: session,
			});

			await service.addUser('call1', 'alice');

			expect(FederationMatrixMock.notifyRTCSession.calledOnce).to.be.true;
			const [call, caller, targets, kind] = FederationMatrixMock.notifyRTCSession.firstCall.args;
			expect(call.federation).to.deep.equal(session);
			expect(caller).to.include({ _id: 'alice' });
			expect(targets.map(({ _id }: { _id: string }) => _id)).to.deep.equal(['bob']);
			expect(kind).to.equal('ring');
			expect(FederationMatrixMock.joinRTCSession.calledBefore(FederationMatrixMock.notifyRTCSession)).to.be.true;
		});

		it('rings only the members of other servers there', async () => {
			fixture = buildGroupCall(
				[
					buildMember({ _id: 'alice' }),
					buildMember({ _id: 'bob', joined: false, joinedAt: undefined }),
					buildMember({ _id: 'dave', joined: false, joinedAt: undefined }),
				],
				{ providerName: 'livekit', federation: session },
			);

			await service.ringMember('alice', 'call1', 'bob');
			await service.ringMember('alice', 'call1', 'dave');

			expect(FederationMatrixMock.notifyRTCSession.calledOnce).to.be.true;
			expect(FederationMatrixMock.notifyRTCSession.firstCall.args[2].map(({ _id }: { _id: string }) => _id)).to.deep.equal(['bob']);
		});

		it('rings nobody elsewhere for a conference outside a federated room', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'alice' }), buildMember({ _id: 'bob', joined: false, joinedAt: undefined })], {
				providerName: 'livekit',
			});

			await service.ringMember('alice', 'call1', 'bob');

			expect(FederationMatrixMock.notifyRTCSession.called).to.be.false;
		});

		// A ring from another server can name anyone; only the room's members can be in its call.
		it('rings nobody here who is not joined to the room', async () => {
			fixture = buildDirectCall([buildMember({ _id: 'bob', federation: bobFederation })], {
				providerName: 'livekit',
				createdBy: { _id: 'bob', username: '@bob:remote.example.org', name: '@bob:remote.example.org' },
				federation: session,
			});
			SubscriptionsCountMock.resolves(0);

			await service.ringFromFederation('call1', 'bob', ['alice']);

			expect(member('alice')).to.be.undefined;
			expect(rings()).to.deep.equal([]);
		});

		it('rings the users here a member of another server calls, as any ring does', async () => {
			fixture = buildDirectCall([buildMember({ _id: 'bob', federation: bobFederation })], {
				providerName: 'livekit',
				createdBy: { _id: 'bob', username: '@bob:remote.example.org', name: '@bob:remote.example.org' },
				federation: session,
			});

			await service.ringFromFederation('call1', 'bob', ['alice']);

			expect(member('alice')).to.include({ joined: false });
			expect(member('alice')?.ringingAt).to.be.instanceOf(Date);
			expect(rings().map(([, payload]) => payload.userId)).to.deep.equal(['alice']);
			expect(rings()[0][1].params).to.deep.equal({ callId: 'call1', rid: 'room1', uid: 'bob' });
			expect(FederationMatrixMock.notifyRTCSession.called).to.be.false;
		});

		it('does not ring again someone already in the call', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'bob', federation: bobFederation }), buildMember({ _id: 'alice' })], {
				providerName: 'livekit',
				federation: session,
			});

			await service.ringFromFederation('call1', 'bob', ['alice']);

			expect(rings()).to.be.empty;
		});

		it('turns down, on the caller server, the ring a user here declines', async () => {
			fixture = buildDirectCall([buildMember({ _id: 'bob', federation: bobFederation }), buildMember({ _id: 'alice', joined: false })], {
				providerName: 'livekit',
				federation: session,
			});

			await service.declineCall('alice', 'call1');

			expect(FederationMatrixMock.declineRTCSession.calledOnce).to.be.true;
			expect(FederationMatrixMock.declineRTCSession.firstCall.args[1]).to.include({ _id: 'alice' });
		});

		it('records a decline from another server without sending it back', async () => {
			fixture = buildDirectCall([buildMember({ _id: 'alice' }), buildMember({ _id: 'bob', joined: false })], {
				providerName: 'livekit',
				federation: session,
			});

			await service.declineCall('bob', 'call1');

			expect(member('bob')).to.include({ declined: true });
			expect(FederationMatrixMock.declineRTCSession.called).to.be.false;
		});
	});
});
