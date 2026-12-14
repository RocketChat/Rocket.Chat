import { afterEach, before, beforeEach, describe, it } from 'node:test';

import type { IDirectVideoConference, IGroupVideoConference, IVideoConferenceUser, VideoConference } from '@rocket.chat/core-typings';
import { isInVideoConference, VideoConferenceStatus, VIDEO_CONF_RINGING_WINDOW_MS } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import {
	buildDirectCall,
	buildGroupCall,
	buildMember,
	cloneFixture,
	createService,
	providerCapabilities,
	resetAll,
	ringedUserIds,
	settingValues,
} from './testHarness';

/**
 * Who gets rung, and when.
 *
 * One suite for the three ways it happens — asking again from the members panel, adding people to a call, and a
 * direct call's callee being rung when its caller finally walks in — because they all answer the same question and
 * all answer it through the same broadcast. They were three files that each loaded the whole service and each
 * rebuilt the same broadcast filter to read the answer out of.
 */

// The single canonical record; `findOneById` hands out a clone of it, whatever projection is asked for.
let fixture: VideoConference;

const VideoConferenceModelMock = {
	findOneById: sinon.stub().callsFake(async () => cloneFixture(fixture)),
	setUsersRingingById: sinon.stub().callsFake(async (_callId: string, uids: string[], ringingAt: Date) => {
		fixture.users.forEach((user) => {
			if (uids.includes(user._id)) {
				(user as IVideoConferenceUser).ringingAt = ringingAt;
			}
		});
	}),
	// Mirrors the model: an entry is pushed as *not* present, whatever the caller passed. Getting this wrong
	// would leave fixture members with no `joined` flag at all, which every reader treats as joined.
	addMemberById: sinon.stub().callsFake(async (_callId: string, member: IVideoConferenceUser) => {
		fixture.users.push({ ...member, joined: false });
	}),
	setUserJoinedById: sinon.stub().resolves(),
	setStatusById: sinon.stub().resolves(),
	setRingingById: sinon.stub().callsFake(async (_callId: string, ringing: boolean) => {
		(fixture as IGroupVideoConference).ringing = ringing;
	}),
	find: sinon.stub().returns({ toArray: async () => [] }),
};

// `notifyUsersAddedToConference` reads the adder and the rung members straight off `Users` and broadcasts a
// desktop notification for each — it must not throw for that to happen, so both calls need to resolve
// something shaped like a real user.
const UsersMock = {
	findOneById: sinon.stub().resolves({ _id: 'caller', username: 'caller.user', name: 'Caller User' }),
	find: sinon.stub().returns({ toArray: sinon.stub().resolves([]) }),
	findByIds: sinon.stub(),
};

// The room's other members, as the subscriptions of a link conference's DM list them.
let roomMemberIds: string[] = [];
const SubscriptionsMock = {
	findByRoomId: sinon.stub().returns({ toArray: sinon.stub().resolves([]) }),
	findByRoomIdAndNotUserId: sinon.stub(),
};

const broadcastStub = sinon.stub().resolves();

// Deliberately NOT overriding '../../../lib/videoConference/constants' — an add rings through
// `shouldRingRecipients`, so stubbing it would quietly suppress the ring the add tests below assert. Where the
// limit itself falls is pinned on the guard in lib/videoConference/memberStatus.test.ts.
let VideoConfService: ReturnType<typeof createService>;

describe('ringing', () => {
	before(() => {
		VideoConfService = createService({
			broadcast: broadcastStub,
			models: { VideoConference: VideoConferenceModelMock, Users: UsersMock, Subscriptions: SubscriptionsMock },
		});
	});

	/**
	 * `notifyUsersAddedToConference` broadcasts one `notify.desktop` per added member, via
	 * `api.broadcast('notify.desktop', memberId, notification)` — a 3-arg call, unlike the 2-arg ring broadcast.
	 * `audioNotificationValue`/room identity live under the notification's own nested `payload` property.
	 */
	const desktopNotifications = (): { memberId: string; payload: Record<string, unknown> }[] =>
		broadcastStub.args
			.filter(([channel]) => channel === 'notify.desktop')
			.map(([, memberId, notification]) => ({
				memberId: memberId as string,
				payload: (notification as { payload: Record<string, unknown> }).payload,
			}));

	const buildUser = (id: string) => ({ _id: id, username: `${id}.user`, name: id, avatarETag: null });

	let service: any;

	const setUp = () => {
		service = new VideoConfService();
		delete settingValues.VideoConf_Conference_Window_Enabled;
		resetAll(
			VideoConferenceModelMock.findOneById,
			VideoConferenceModelMock.setUsersRingingById,
			VideoConferenceModelMock.setUserJoinedById,
			VideoConferenceModelMock.addMemberById,
			VideoConferenceModelMock.setRingingById,
			UsersMock.findOneById,
			UsersMock.find,
			UsersMock.findByIds,
			SubscriptionsMock.findByRoomIdAndNotUserId,
			broadcastStub,
		);
		VideoConferenceModelMock.findOneById.callsFake(async () => cloneFixture(fixture));
		VideoConferenceModelMock.addMemberById.callsFake(async (_callId: string, member: IVideoConferenceUser) => {
			fixture.users.push({ ...member, joined: false });
		});
		UsersMock.findOneById.resolves({ _id: 'caller', username: 'caller.user', name: 'Caller User' });
		UsersMock.find.returns({ toArray: sinon.stub().resolves([]) });
		UsersMock.findByIds.callsFake((ids: string[]) => ({ toArray: async () => ids.map(buildUser) }));
		SubscriptionsMock.findByRoomIdAndNotUserId.callsFake((_rid: string, uid: string) => ({
			toArray: async () => roomMemberIds.filter((id) => id !== uid).map((id) => ({ u: { _id: id } })),
		}));
		broadcastStub.resolves();
	};

	describe('VideoConfService.ringMember', () => {
		beforeEach(setUp);

		// The base case: a member added to the call but who never answered has no active presence, so a second
		// ring is the only way to reach them.
		it('rings a member who was never in the call', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' }), buildMember({ _id: 'neverJoined', joined: false, joinedAt: undefined })]);

			const result = await service.ringMember('caller', 'call1', 'neverJoined');

			expect(result).to.be.true;
			expect(ringedUserIds(broadcastStub)).to.deep.equal(['neverJoined']);
		});

		// "Call them back" is exactly this shape: they were on the call and aren't anymore. `isInVideoConference`
		// says `joined: true` with a `leftAt` is not currently present, so they must be rung the same as anyone
		// who never picked up.
		it('rings a member who joined the call and then left it', async () => {
			fixture = buildGroupCall([
				buildMember({ _id: 'caller' }),
				buildMember({ _id: 'wentQuiet', joined: true, leftAt: new Date('2026-01-01T00:15:00.000Z') }),
			]);

			const result = await service.ringMember('caller', 'call1', 'wentQuiet');

			expect(result).to.be.true;
			expect(ringedUserIds(broadcastStub)).to.deep.equal(['wentQuiet']);
		});

		// Someone already on the call has no reason to be interrupted by a ring meant for people who aren't there.
		it('does not ring a member who is currently in the call', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' }), buildMember({ _id: 'stillHere', joined: true })]);

			const result = await service.ringMember('caller', 'call1', 'stillHere');

			expect(result).to.be.false;
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		// The caller is the one asking for the retry, not a target of it — this has to hold even for a caller
		// entry that would otherwise read as absent (e.g. written with `joined: false`).
		it('never rings the caller themselves, even if their own entry looks absent', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller', joined: false, joinedAt: undefined })]);

			const result = await service.ringMember('caller', 'call1', 'caller');

			expect(result).to.be.false;
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		// A phone that is ringing right now has nothing more to ask of it — re-ringing would just restart the
		// sound under the callee's finger. The window is what separates "ringing" from "was rung and ignored".
		it('does not ring a member whose phone is still ringing from the last attempt', async () => {
			fixture = buildGroupCall([
				buildMember({ _id: 'caller' }),
				buildMember({ _id: 'stillRinging', joined: false, joinedAt: undefined, ringingAt: new Date() }),
			]);

			const result = await service.ringMember('caller', 'call1', 'stillRinging');

			expect(result).to.be.false;
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		// Once the window has passed, an unanswered ring is exactly what "ring again" exists for.
		it('rings a member whose previous ring already went unanswered', async () => {
			fixture = buildGroupCall([
				buildMember({ _id: 'caller' }),
				buildMember({
					_id: 'ignoredIt',
					joined: false,
					joinedAt: undefined,
					ringingAt: new Date(Date.now() - VIDEO_CONF_RINGING_WINDOW_MS - 1_000),
				}),
			]);

			const result = await service.ringMember('caller', 'call1', 'ignoredIt');

			expect(result).to.be.true;
			expect(ringedUserIds(broadcastStub)).to.deep.equal(['ignoredIt']);
		});

		// Membership is what a ring targets, so someone who was never added to this call isn't ringable through
		// it — the endpoint would otherwise be a way to make any user's phone ring.
		it('rings nobody for a user who is not a member of the call', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' })]);

			const result = await service.ringMember('caller', 'call1', 'stranger');

			expect(result).to.be.false;
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		// A conference that already ended is not something you can still ring people into — `ringMember` must
		// bail out before even looking at the member.
		it('rings nobody for a conference that has already ended', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' }), buildMember({ _id: 'absent', joined: false, joinedAt: undefined })], {
				endedAt: new Date('2026-01-01T01:00:00.000Z'),
			});

			const result = await service.ringMember('caller', 'call1', 'absent');

			expect(result).to.be.false;
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});
	});

	describe('VideoConfService.addMembers', () => {
		beforeEach(setUp);

		// Added, not arrived: adding somebody to a call is not answering it for them, so nothing here may mark them
		// as being in it.
		it('registers each named user as a member without marking them present, and returns the ids added', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' })]);
			const newUsers = [buildUser('newUser1'), buildUser('newUser2')];
			UsersMock.find.returns({ toArray: sinon.stub().resolves(newUsers) });

			const result = await service.addMembers('caller', 'call1', ['newUser1.user', 'newUser2.user']);

			expect(result.sort()).to.deep.equal(['newUser1', 'newUser2']);
			expect(VideoConferenceModelMock.addMemberById.callCount).to.equal(2);
			VideoConferenceModelMock.addMemberById.args.forEach(([callId]) => expect(callId).to.equal('call1'));
			expect(VideoConferenceModelMock.addMemberById.args.map(([, member]) => member._id).sort()).to.deep.equal(['newUser1', 'newUser2']);

			const added = fixture.users.filter(({ _id }) => ['newUser1', 'newUser2'].includes(_id));
			expect(added).to.have.length(2);
			added.forEach((member) => expect(isInVideoConference(member)).to.be.false);
		});

		// Overwriting an existing entry would wipe out whatever `joinedAt`/`declined` state the member already
		// has — this is the guard that stops an add from clobbering a member who is already present.
		it('skips a user who already has a users[] entry, leaving their existing state untouched', async () => {
			const existingJoinedAt = new Date('2026-01-01T00:10:00.000Z');
			fixture = buildGroupCall([
				buildMember({ _id: 'caller' }),
				buildMember({ _id: 'already', joined: true, joinedAt: existingJoinedAt, declined: true }),
			]);
			UsersMock.find.returns({ toArray: sinon.stub().resolves([buildUser('already')]) });

			const result = await service.addMembers('caller', 'call1', ['already.user']);

			expect(result).to.deep.equal([]);
			expect(VideoConferenceModelMock.addMemberById.called).to.be.false;

			const existing = fixture.users.filter((user) => user._id === 'already');
			expect(existing).to.have.length(1);
			expect(existing[0].joinedAt).to.equal(existingJoinedAt);
			expect(existing[0].declined).to.be.true;
		});

		it('rings everyone actually added', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' })]);
			const newUsers = [buildUser('newUser1'), buildUser('newUser2')];
			UsersMock.find.returns({ toArray: sinon.stub().resolves(newUsers) });

			const result = await service.addMembers('caller', 'call1', ['newUser1.user', 'newUser2.user']);

			expect(result.sort()).to.deep.equal(['newUser1', 'newUser2']);
			expect(ringedUserIds(broadcastStub).sort()).to.deep.equal(['newUser1', 'newUser2']);
		});

		// A finished call is not something to add people to — and certainly not something to ring them into.
		it('adds nobody and rings nobody on a conference that has already ended', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' })], { endedAt: new Date('2026-01-01T01:00:00.000Z') });
			UsersMock.find.returns({ toArray: sinon.stub().resolves([buildUser('newUser1')]) });

			const result = await service.addMembers('caller', 'call1', ['newUser1.user']);

			expect(result).to.deep.equal([]);
			expect(VideoConferenceModelMock.addMemberById.called).to.be.false;
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		// Nobody was actually added (every requested user was already a member) — there is nobody new to ring.
		it('rings nobody when nobody was added', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' }), buildMember({ _id: 'already' })]);
			UsersMock.find.returns({ toArray: sinon.stub().resolves([buildUser('already')]) });

			const result = await service.addMembers('caller', 'call1', ['already.user']);

			expect(result).to.deep.equal([]);
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		// A call must not announce itself with the new-message sound (`audioNotificationValue: 'none'`), and its
		// click must not try to open a room the member may not be able to see (no `payload.name`).
		it('sends a silent desktop notification with no room name for each added member', async () => {
			fixture = buildGroupCall([buildMember({ _id: 'caller' })]);
			const newUsers = [buildUser('newUser1')];
			UsersMock.find.returns({ toArray: sinon.stub().resolves(newUsers) });
			UsersMock.findOneById.resolves({ _id: 'caller', username: 'caller.user', name: 'Caller User' });

			await service.addMembers('caller', 'call1', ['newUser1.user']);

			const notifications = desktopNotifications();
			expect(notifications).to.have.length(1);
			expect(notifications[0].memberId).to.equal('newUser1');
			expect(notifications[0].payload).to.include({ audioNotificationValue: 'none' });
			expect(notifications[0].payload).to.not.have.property('name');
		});
	});

	// Creating the call is not asking anyone to answer it: the caller lands on the preflight first, and being rung
	// into a call whose caller is still choosing a camera means answering to an empty room.
	describe('VideoConfService: ringing a direct call when its caller arrives', () => {
		beforeEach(setUp);

		// `CALLING` because that is what such a call is: created, and waiting for its caller to walk in. Only then
		// does `updateDirectCall` move it to `STARTED`, which is also what stops a later arrival ringing anyone.
		const directCall = (callee: Partial<IVideoConferenceUser> = {}): IDirectVideoConference =>
			buildDirectCall(
				[
					buildMember({ _id: 'creator', joined: false, joinedAt: undefined }),
					buildMember({ _id: 'callee', joined: false, joinedAt: undefined, ...callee }),
				],
				{ status: VideoConferenceStatus.CALLING },
			);

		beforeEach(() => {
			fixture = directCall();
			UsersMock.findOneById.callsFake(async (uid: string) => ({ _id: uid, username: uid, name: uid, avatarETag: null }));
			// Ring-on-arrival only exists for embedded providers, whose caller sits on a preflight screen first.
			providerCapabilities.current = { embedded: true };
		});

		afterEach(() => {
			providerCapabilities.current = undefined;
		});

		it('rings the callee when the caller joins', async () => {
			await service.addUser('call1', 'creator');

			expect(VideoConferenceModelMock.setUsersRingingById.calledWith('call1', ['callee'])).to.be.true;
		});

		it('rings nobody when the callee is the one arriving', async () => {
			await service.addUser('call1', 'callee');

			expect(VideoConferenceModelMock.setUsersRingingById.called).to.be.false;
		});

		// Rejoining must not ring anyone again — the call window's own "ring again" is how a second attempt is asked
		// for.
		it('does not ring someone who has already been rung', async () => {
			fixture = directCall({ ringingAt: new Date('2026-01-01T00:00:00.000Z') });

			await service.addUser('call1', 'creator');

			expect(VideoConferenceModelMock.setUsersRingingById.called).to.be.false;
		});

		it('does not ring someone who already declined', async () => {
			fixture = directCall({ declined: true });

			await service.addUser('call1', 'creator');

			expect(VideoConferenceModelMock.setUsersRingingById.called).to.be.false;
		});

		it('does not ring someone who is already in the call', async () => {
			fixture = directCall({ joined: true, joinedAt: new Date('2026-01-01T00:00:00.000Z') });

			await service.addUser('call1', 'creator');

			expect(VideoConferenceModelMock.setUsersRingingById.called).to.be.false;
		});

		// A call that rang at creation never put its callee in `users` — they enter by answering — so there is
		// nobody unasked for the arrival to reach, and the question answers itself without consulting any setting.
		// That is what makes an admin toggling the window mid-call unable to ring a callee who was already rung.
		it('rings nobody at all for a call that rang when it was created', async () => {
			fixture = buildDirectCall([buildMember({ _id: 'creator', joined: false, joinedAt: undefined })], {
				status: VideoConferenceStatus.CALLING,
			});

			await service.addUser('call1', 'creator');

			expect(VideoConferenceModelMock.setUsersRingingById.called).to.be.false;
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		// Someone added to a call already under way, deliberately without a ring: the creator turning up again is not
		// a reason to ring them. Asking only whether a member is unasked can't tell the two apart — a call still
		// waiting for its caller can, because it is the only one still `CALLING`.
		it('rings nobody added after the call started, however unasked they are', async () => {
			fixture = buildDirectCall(
				[buildMember({ _id: 'creator', joined: true }), buildMember({ _id: 'addedQuietly', joined: false, joinedAt: undefined })],
				{ status: VideoConferenceStatus.STARTED },
			);

			await service.addUser('call1', 'creator');

			expect(VideoConferenceModelMock.setUsersRingingById.called).to.be.false;
			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		// The window renders every provider's call inside Rocket.Chat, so the caller sits on a preflight whatever the
		// provider is, and the callee is a member waiting to be asked. Reading only the provider's capability left a
		// direct call ringing nobody at all once the window was enabled.
		it('rings the callee when the caller arrives, for any provider, once the call window is enabled', async () => {
			providerCapabilities.current = undefined;
			settingValues.VideoConf_Conference_Window_Enabled = true;

			await service.addUser('call1', 'creator');

			expect(VideoConferenceModelMock.setUsersRingingById.calledOnce).to.be.true;
			expect(VideoConferenceModelMock.setUsersRingingById.firstCall.args[1]).to.deep.equal(['callee']);
			expect(ringedUserIds(broadcastStub)).to.deep.equal(['callee']);
		});
	});

	// A direct call has no name to carry a link's, so a link started in a DM is a group conference; it rings the DM's
	// other members the way a direct call rings its callee, when its starter arrives.
	describe("VideoConfService: ringing a DM when a link's conference starter arrives", () => {
		beforeEach(setUp);

		const linkCall = (overrides: Partial<IGroupVideoConference> = {}): IGroupVideoConference =>
			buildGroupCall([], { conferenceRoomId: 'link1', ringing: true, ...overrides });

		beforeEach(() => {
			fixture = linkCall();
			roomMemberIds = ['creator', 'other'];
			UsersMock.findOneById.callsFake(async (uid: string) => buildUser(uid));
			providerCapabilities.current = { embedded: true };
		});

		afterEach(() => {
			providerCapabilities.current = undefined;
		});

		it("rings a one-to-one DM's other member once", async () => {
			await service.addUser('call1', 'creator');

			expect(ringedUserIds(broadcastStub)).to.deep.equal(['other']);
			expect(VideoConferenceModelMock.addMemberById.calledWithMatch('call1', { _id: 'other' })).to.be.true;
			expect(VideoConferenceModelMock.setUsersRingingById.calledOnceWith('call1', ['other'])).to.be.true;
			expect(VideoConferenceModelMock.setRingingById.calledWith('call1', false)).to.be.true;
		});

		it("rings a group DM's other members", async () => {
			roomMemberIds = ['creator', 'second', 'third'];

			await service.addUser('call1', 'creator');

			expect(ringedUserIds(broadcastStub)).to.have.members(['second', 'third']);
		});

		// A channel's link conference is created without the ring: the call is announced there, not rung.
		it('rings nobody for a conference created without the ring', async () => {
			fixture = linkCall({ ringing: false });

			await service.addUser('call1', 'creator');

			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
			expect(SubscriptionsMock.findByRoomIdAndNotUserId.called).to.be.false;
		});

		it('rings nobody when someone other than the starter arrives', async () => {
			await service.addUser('call1', 'other');

			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});

		it('rings nobody again when the starter rejoins', async () => {
			await service.addUser('call1', 'creator');
			fixture.users = fixture.users.map((user) => (user._id === 'creator' ? { ...user, joined: true, leftAt: new Date() } : user));
			resetAll(broadcastStub, VideoConferenceModelMock.setUsersRingingById);

			await service.addUser('call1', 'creator');

			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
			expect(VideoConferenceModelMock.setUsersRingingById.called).to.be.false;
		});

		it('rings nobody who was already asked', async () => {
			fixture = linkCall({ users: [buildMember({ _id: 'other', joined: false, joinedAt: undefined, declined: true })] });

			await service.addUser('call1', 'creator');

			expect(ringedUserIds(broadcastStub)).to.deep.equal([]);
		});
	});
});
