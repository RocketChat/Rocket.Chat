import { afterEach, before, beforeEach, describe, it, mock } from 'node:test';

import type { IVideoConferenceUser, VideoConference } from '@rocket.chat/core-typings';
import { UserStatus } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';
import { expect } from 'chai';
import sinon from 'sinon';

import { buildGroupCall, buildMember, cloneFixture, commonServiceStubs, providerCapabilities, resetAll } from './testHarness';
import { PRESENCE_LEASE_MS } from '../../../lib/videoConference/presence';

/**
 * The claim this suite is about is made through `Presence`, which the shared harness has no stub for — so this one
 * assembles `@rocket.chat/core-services` itself rather than teaching every other spec about presence.
 */

let fixture: VideoConference;

const PresenceMock = {
	setActiveState: sinon.stub().resolves(true),
	endActiveState: sinon.stub().resolves(true),
};

const VideoConferenceModelMock = {
	findOneById: sinon.stub().callsFake(async () => cloneFixture(fixture)),
	findActiveWithMembers: sinon.stub().callsFake(() => ({
		async *[Symbol.asyncIterator]() {
			yield cloneFixture(fixture);
		},
	})),
	addMemberById: sinon.stub().resolves(),
	setUserJoinedById: sinon.stub().resolves(),
	setUserLeftById: sinon.stub().callsFake(async (_callId: string, uid: string, leftAt: Date) => {
		const member = fixture.users.find((user) => user._id === uid);
		if (member) {
			(member as IVideoConferenceUser).leftAt = leftAt;
		}
	}),
	// Mirrors the model's atomic contract: no match (ended call, unknown member, reported leave) answers `null`;
	// a match renews the lease and says whether it revived an inferred departure — all in one step.
	renewUserPresenceById: sinon.stub().callsFake(async (_callId: string, uid: string) => {
		if (fixture.endedAt) {
			return null;
		}
		const member = fixture.users.find((user) => user._id === uid);
		if (!member || (member.leftAt && member.leftReason !== 'timeout')) {
			return null;
		}
		const revived = !!member.leftAt && member.leftReason === 'timeout';
		delete member.leftAt;
		delete member.leftReason;
		member.lastSeenAt = new Date();
		return { revived, rid: fixture.rid, providerName: fixture.providerName };
	}),
	setDataById: sinon.stub().callsFake(async (_callId: string, data: Partial<VideoConference>) => {
		Object.assign(fixture, data);
	}),
	setStatusById: sinon.stub().resolves(),
	unsetUserRingingById: sinon.stub().resolves(),
	addUserProviderParticipantById: sinon.stub().resolves(),
	setUserProviderParticipantLeftById: sinon.stub().resolves(),
	setUserJoinedIfConnectedById: sinon.stub().resolves(true),
	setUserLeftIfDisconnectedById: sinon.stub().resolves(true),
	find: sinon.stub().returns({ toArray: async () => [] }),
};

const UsersMock = { findOneById: sinon.stub().resolves({ _id: 'joiner', language: 'en' }) };

const broadcastStub = sinon.stub().resolves();

let VideoConfService: any;

before(async () => {
	const stubs: Record<string, Record<string, unknown>> = {
		...commonServiceStubs,
		'@rocket.chat/core-services': {
			api: { broadcast: broadcastStub },
			ServiceClassInternal: class {
				onEvent() {
					/* no-op */
				}
			},
			Message: { saveSystemMessage: sinon.stub().resolves() },
			Room: { addUserToRoom: sinon.stub().resolves() },
			Presence: PresenceMock,
		},
		'../../../lib/videoConference/constants': { availabilityErrors: {}, shouldRingRecipients: () => false, CALL_FACES_SHOWN: 2 },
	};
	for (const [specifier, exports] of Object.entries(stubs)) {
		mock.module(specifier, { exports });
	}
	({ VideoConfService } = await import('./service'));
	mock.restoreAll();
});

const ts = new Date('2026-08-02T10:00:00.000Z');
const at = (offsetMs: number) => new Date(ts.getTime() + offsetMs);

describe('VideoConfService presence while in a call', () => {
	let service: any;

	before(() => {
		mockModel('Users', UsersMock);
		mockModel('VideoConference', VideoConferenceModelMock);
		mockModel('Subscriptions', {
			findByRoomIdAndNotUserId: sinon.stub().returns({ toArray: sinon.stub().resolves([]), forEach: sinon.stub().resolves() }),
			findByRoomId: sinon.stub().returns({ toArray: sinon.stub().resolves([]) }),
		});
	});

	beforeEach(() => {
		service = new VideoConfService();
		resetAll(
			PresenceMock.setActiveState,
			PresenceMock.endActiveState,
			VideoConferenceModelMock.setUserLeftById,
			VideoConferenceModelMock.setUserJoinedById,
			VideoConferenceModelMock.renewUserPresenceById,
			VideoConferenceModelMock.setUserJoinedIfConnectedById,
			VideoConferenceModelMock.setUserLeftIfDisconnectedById,
			broadcastStub,
		);
		PresenceMock.setActiveState.resolves(true);
		VideoConferenceModelMock.setUserJoinedIfConnectedById.resolves(true);
		VideoConferenceModelMock.setUserLeftIfDisconnectedById.resolves(true);
		// The busy claim only exists for embedded providers — they are the ones with a leave/sweep to release it.
		providerCapabilities.current = { embedded: true };
	});

	afterEach(() => {
		providerCapabilities.current = undefined;
	});

	// Being in a call is being busy, and saying so is what stops people ringing someone mid-conversation.
	it('claims busy when a member joins', async () => {
		fixture = buildGroupCall([buildMember({ _id: 'host' })]);

		await service.addUser('call1', 'joiner');

		expect(PresenceMock.setActiveState.calledOnce).to.be.true;
		const [uid, claim] = PresenceMock.setActiveState.firstCall.args;
		expect(uid).to.equal('joiner');
		expect(claim).to.include({ statusDefault: UserStatus.BUSY, statusSource: 'internal', statusId: 'video-conference' });
	});

	// A *claim* rather than a status: the presence service keeps whatever it displaced and hands it back, so the
	// status someone chose before the call is the status they have after it. Ending by id is what lets a voice call's
	// own claim end in either order relative to this one.
	it('ends the claim by id when they leave, so their own status returns', async () => {
		fixture = buildGroupCall([buildMember({ _id: 'other' }), buildMember({ _id: 'leaver' })]);

		await service.leaveCall('leaver', 'call1');

		expect(PresenceMock.endActiveState.calledWith('leaver', 'video-conference')).to.be.true;
	});

	// The departure nobody reported: a crashed tab leaves a status on busy, which is exactly the sort of thing
	// nobody thinks to put right by hand.
	it('ends the claim for a member whose presence lease ran out', async () => {
		fixture = buildGroupCall([buildMember({ _id: 'gone', lastSeenAt: at(-PRESENCE_LEASE_MS) })]);

		await service.expirePresenceLeases(at(0));

		expect(PresenceMock.endActiveState.calledWith('gone', 'video-conference')).to.be.true;
	});

	// When the call itself ends there is no leave left to arrive, so everyone still in it is owed their status back.
	it('ends the claim for everyone still in a call that ends', async () => {
		fixture = buildGroupCall([
			buildMember({ _id: 'present' }),
			buildMember({ _id: 'left-earlier', leftAt: at(-60_000) }),
			buildMember({ _id: 'never-joined', joined: false, joinedAt: undefined }),
		]);

		await service.endCall('call1');

		const released = PresenceMock.endActiveState.args.map((args: any[]) => args[0] as string);
		expect(released).to.include('present');
		expect(released).to.not.include('left-earlier');
		expect(released).to.not.include('never-joined');
	});

	// Presence is a courtesy. A presence service that is down, or slow, or unlicensed must not be able to stop
	// someone joining a call.
	it('lets the join through when presence cannot be set', async () => {
		fixture = buildGroupCall([buildMember({ _id: 'host' })]);
		PresenceMock.setActiveState.rejects(new Error('presence is unavailable'));

		await service.addUser('call1', 'joiner');

		expect(VideoConferenceModelMock.setUserJoinedById.calledWith('call1', 'joiner')).to.be.true;
	});

	// The sweep can be wrong: it gave up on a window that was only throttled, released the busy claim and told
	// everyone the roster shrank. The heartbeat that revives the member is the correction, so it has to undo
	// both — an ordinary renewal, by contrast, changes nothing anyone can see and must stay silent.
	describe('when a heartbeat revives an inferred departure', () => {
		const conferenceUpdates = (): number => broadcastStub.args.filter((args: unknown[]) => args[0] === 'video-conference.updated').length;

		it('re-claims busy for the revived member', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'reviver', leftAt: at(-60_000), leftReason: 'timeout' })]);

			await service.renewPresence('reviver', 'call1');

			expect(VideoConferenceModelMock.renewUserPresenceById.calledOnce).to.be.true;
			expect(PresenceMock.setActiveState.calledWith('reviver')).to.be.true;
			expect(conferenceUpdates()).to.be.greaterThan(0);
		});

		it('changes nothing visible on an ordinary renewal', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'present', lastSeenAt: at(0) })]);

			await service.renewPresence('present', 'call1');

			expect(VideoConferenceModelMock.renewUserPresenceById.calledOnce).to.be.true;
			expect(PresenceMock.setActiveState.called).to.be.false;
			expect(conferenceUpdates()).to.equal(0);
		});

		// A reported departure is the member's own word, and a stale heartbeat racing in behind it must not carry
		// any of the revival's side effects. The model's answer is atomic with the write, so even a leave reported
		// between the heartbeat arriving and the write landing answers "no match" — never a revival.
		it('does nothing when the departure was reported, however the heartbeat races it', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'choseToLeave', leftAt: at(-60_000) })]);

			await service.renewPresence('choseToLeave', 'call1');

			expect(PresenceMock.setActiveState.called).to.be.false;
			expect(conferenceUpdates()).to.equal(0);
			const member = fixture.users.find((user) => user._id === 'choseToLeave');
			expect(member?.leftAt, 'a reported departure must never be cleared by a heartbeat').to.not.be.undefined;
		});

		// The worst shape of a late heartbeat: the lease expiry that evicted this member is what emptied and ended
		// the call, and the busy release that came with ending it was the last one there would ever be. Reviving
		// them now would regenerate a member inside an ENDED conference and claim busy with no release path left.
		it('does nothing at all for a heartbeat against a call that already ended', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'tooLate', leftAt: at(-60_000), leftReason: 'timeout' })], {
				endedAt: at(-30_000),
			});

			await service.renewPresence('tooLate', 'call1');

			expect(PresenceMock.setActiveState.called).to.be.false;
			expect(conferenceUpdates()).to.equal(0);
			const member = fixture.users.find((user) => user._id === 'tooLate');
			expect(member?.leftAt, 'the departure must stand — the call is over').to.not.be.undefined;
		});

		// The busy claim is the embedded lifecycle's; the roster correction is everyone's.
		it('announces the revival without claiming busy for a non-embedded provider', async () => {
			providerCapabilities.current = undefined;
			fixture = buildGroupCall([buildMember({ _id: 'reviver', leftAt: at(-60_000), leftReason: 'timeout' })]);

			await service.renewPresence('reviver', 'call1');

			expect(PresenceMock.setActiveState.called).to.be.false;
			expect(conferenceUpdates()).to.be.greaterThan(0);
		});
	});

	// A non-embedded provider (Jitsi, Meet, ...) has no leave, no heartbeat and no sweep — nothing would ever
	// release the claim, so a single Jitsi call would leave the user stuck on Busy forever.
	describe('for a non-embedded provider', () => {
		beforeEach(() => {
			providerCapabilities.current = undefined;
		});

		it('never claims busy on join, but still records the join', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'host' })]);

			await service.addUser('call1', 'joiner');

			expect(PresenceMock.setActiveState.called).to.be.false;
			expect(VideoConferenceModelMock.setUserJoinedById.calledWith('call1', 'joiner')).to.be.true;
		});

		// No claim was ever made, so there is nothing to release — and releasing anyway would end a claim some
		// other feature (a voice call) legitimately holds.
		it('does not release anything on leave', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'other' }), buildMember({ _id: 'leaver' })]);

			await service.leaveCall('leaver', 'call1');

			expect(PresenceMock.endActiveState.called).to.be.false;
		});

		it('does not release anything when the call ends', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'present' })]);

			await service.endCall('call1');

			expect(PresenceMock.endActiveState.called).to.be.false;
		});
	});

	// Pexip: the provider's report of who is connected is what puts a member in the call, so it is also what makes
	// them busy. Joining from Rocket.Chat says nothing about whether they ever connect.
	describe('for a provider that reports presence', () => {
		const connection = (id: string, endedAt?: Date) => ({ id, connectedAt: at(-60_000), ...(endedAt && { leftAt: endedAt }) });

		beforeEach(() => {
			providerCapabilities.current = { providerPresence: true };
			fixture = buildGroupCall([buildMember({ _id: 'host' }), buildMember({ _id: 'joiner', joined: false, joinedAt: undefined })]);
		});

		it('does not claim busy when a member joins from Rocket.Chat', async () => {
			await service.addUser('call1', 'joiner');

			expect(PresenceMock.setActiveState.called).to.be.false;
		});

		it('claims busy when the provider reports their first connection', async () => {
			await service.recordProviderParticipant('call1', 'joiner', connection('p1'));

			expect(PresenceMock.setActiveState.calledOnce).to.be.true;
			const [uid, claim] = PresenceMock.setActiveState.firstCall.args;
			expect(uid).to.equal('joiner');
			expect(claim).to.include({ statusDefault: UserStatus.BUSY, statusSource: 'internal', statusId: 'video-conference' });
		});

		// A second window or device of somebody already in the call changes nothing about them.
		it('claims nothing more for a connection of somebody already in the call', async () => {
			VideoConferenceModelMock.setUserJoinedIfConnectedById.resolves(false);

			await service.recordProviderParticipant('call1', 'joiner', connection('p2'));

			expect(PresenceMock.setActiveState.called).to.be.false;
		});

		it('ends the claim when their last connection ends', async () => {
			await service.recordProviderParticipant('call1', 'joiner', connection('p1', at(0)));

			expect(PresenceMock.endActiveState.calledWith('joiner', 'video-conference')).to.be.true;
			expect(PresenceMock.setActiveState.called).to.be.false;
		});

		// Closing one of two windows leaves them in the call, and busy.
		it('keeps the claim while another of their connections is up', async () => {
			VideoConferenceModelMock.setUserLeftIfDisconnectedById.resolves(false);

			await service.recordProviderParticipant('call1', 'joiner', connection('p1', at(0)));

			expect(PresenceMock.endActiveState.called).to.be.false;
		});

		// The provider reporting the conference over is the last word for whoever it had not yet reported leaving.
		it('ends the claim for everyone still in a call that ends', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'present' }), buildMember({ _id: 'left-earlier', leftAt: at(-60_000) })]);

			await service.endCall('call1');

			const released = PresenceMock.endActiveState.args.map((args: any[]) => args[0] as string);
			expect(released).to.include('present');
			expect(released).to.not.include('left-earlier');
		});
	});
});
