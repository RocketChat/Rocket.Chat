// `BaseRaw` participates in a circular import that leaves it uninitialized when this module is loaded
// directly by jest. Only its constructor matters here, so it is stubbed out.
jest.mock('./BaseRaw', () => ({
	BaseRaw: class {
		constructor(
			public db: unknown,
			public name?: string,
		) {}
	},
}));

// oxlint-disable-next-line import-x/first -- must be registered before the module under test is loaded
import { MatrixRTCMembershipsRaw } from './MatrixRTCMemberships';

const setupModel = () => {
	const findOne = jest.fn().mockResolvedValue(null);
	const model = new MatrixRTCMembershipsRaw({ collection: () => ({}) } as never);
	Object.defineProperty(model, 'findOne', { value: findOne });

	return { model, findOne };
};

describe('MatrixRTCMembershipsRaw.findOneRemoteByUserId', () => {
	it("should look among other servers' memberships of the user in the room, with the caller's options", async () => {
		const { model, findOne } = setupModel();

		await model.findOneRemoteByUserId('!room:remote', '@bob:remote', { sort: { joinedAt: -1 } });

		expect(findOne).toHaveBeenCalledWith({ mrid: '!room:remote', userId: '@bob:remote', local: false }, { sort: { joinedAt: -1 } });
	});
});

describe('MatrixRTCMembershipsRaw.findOneLatestLiveRemoteByUserId', () => {
	it('should leave out expired memberships before picking the latest-joined one', async () => {
		const { model, findOne } = setupModel();
		const now = new Date('2026-08-01T12:00:00Z');

		await model.findOneLatestLiveRemoteByUserId('!room:remote', '@bob:remote', now);

		expect(findOne).toHaveBeenCalledWith(
			{ mrid: '!room:remote', userId: '@bob:remote', local: false, expiresAt: { $gt: now } },
			{ sort: { joinedAt: -1 } },
		);
	});
});

describe('MatrixRTCMembershipsRaw.findOneActiveRemoteBySession', () => {
	it("should look only at other servers' memberships in the session that still count", async () => {
		const { model, findOne } = setupModel();
		const now = new Date('2026-08-01T12:00:00Z');

		await model.findOneActiveRemoteBySession('!room:remote', 'm.call#ROOM', now);

		expect(findOne).toHaveBeenCalledWith(
			{ mrid: '!room:remote', slotId: 'm.call#ROOM', local: false, expiresAt: { $gt: now } },
			{ projection: { _id: 1 } },
		);
	});
});

describe('MatrixRTCMembershipsRaw.findOneRemoteByEventIdAndUserId', () => {
	it('should look for the membership another server announced by that event, for that user', async () => {
		const { model, findOne } = setupModel();

		await model.findOneRemoteByEventIdAndUserId('!room:remote', '$join', '@bob:remote');

		expect(findOne).toHaveBeenCalledWith({ mrid: '!room:remote', eventId: '$join', userId: '@bob:remote', local: false }, undefined);
	});
});

describe('MatrixRTCMembershipsRaw rings', () => {
	it('should record when a ring was recorded, so the latest one can be found', async () => {
		const model = new MatrixRTCMembershipsRaw({ collection: () => ({}) } as never);
		const updateOne = jest.fn().mockResolvedValue({});
		Object.defineProperty(model, 'updateOne', { value: updateOne });

		await model.setNotificationById('m1', { eventId: '$ring', userIds: ['@alice:rc'] });

		expect(updateOne).toHaveBeenCalledWith(
			{ _id: 'm1' },
			{ $set: { notification: { eventId: '$ring', userIds: ['@alice:rc'], rungAt: expect.any(Date) } } },
		);
	});

	it('should find the membership whose latest ring rang the user, by ring time', async () => {
		const { model, findOne } = setupModel();

		await model.findOneRemoteRinging('call1', '@alice:rc');

		expect(findOne).toHaveBeenCalledWith(
			{ 'callId': 'call1', 'local': false, 'notification.userIds': '@alice:rc' },
			{ sort: { 'notification.rungAt': -1 } },
		);
	});
});

describe('MatrixRTCMembershipsRaw.removeExpiredByIds', () => {
	// A membership renewed between the sweep reading it and forgetting it counts again, and must stay.
	it('should forget only the given memberships still expired at the cutoff', async () => {
		const model = new MatrixRTCMembershipsRaw({ collection: () => ({}) } as never);
		const deleteMany = jest.fn().mockResolvedValue({ deletedCount: 1 });
		Object.defineProperty(model, 'deleteMany', { value: deleteMany });
		const now = new Date('2026-08-01T10:00:00Z');

		await model.removeExpiredByIds(['m1', 'm2'], now);

		expect(deleteMany).toHaveBeenCalledWith({ _id: { $in: ['m1', 'm2'] }, expiresAt: { $lte: now } });
	});
});

describe('MatrixRTCMembershipsRaw.upsertRemote', () => {
	const membership = {
		rid: 'room1',
		mrid: '!room:remote',
		slotId: 'm.call#ROOM',
		mode: 'compatibility',
		userId: '@bob:remote',
		uid: 'bob',
		deviceId: 'DEV',
		memberId: 'join-2',
		stateKey: '_@bob:remote_DEV_m.call',
		eventId: '$join2',
		transport: { type: 'livekit', serviceUrl: 'https://remote/jwt' },
		serverName: 'remote',
		livekitIdentity: '@bob:remote:DEV',
		joinedAt: new Date('2026-08-01T10:00:00Z'),
		expiresAt: new Date('2026-08-01T14:00:00Z'),
	} as const;

	// The state key outlives a join: the device leaving and joining again only shows as a new member id.
	it('should start a new join under the same state key afresh, and keep the first sight of a refreshed one', async () => {
		const model = new MatrixRTCMembershipsRaw({ collection: () => ({}) } as never);
		const updateOne = jest.fn().mockResolvedValue({});
		Object.defineProperty(model, 'updateOne', { value: updateOne });
		const { joinedAt, ...rest } = membership;

		await model.upsertRemote(membership);

		const key = { mrid: '!room:remote', userId: '@bob:remote', mode: 'compatibility', local: false };
		const stateKey = '_@bob:remote_DEV_m.call';
		expect(updateOne).toHaveBeenNthCalledWith(
			1,
			{ ...key, stateKey, memberId: { $ne: 'join-2' } },
			{ $set: { joinedAt }, $unset: { hand: 1, notification: 1 } },
		);
		expect(updateOne).toHaveBeenNthCalledWith(
			2,
			{ ...key, stateKey },
			{ $set: { ...rest, local: false }, $setOnInsert: { joinedAt } },
			{ upsert: true },
		);
	});

	// A sticky membership's member id is fresh for every join, so a rejoin never lands on an earlier one.
	it('should key a sticky membership by its member id, with nothing to start afresh', async () => {
		const model = new MatrixRTCMembershipsRaw({ collection: () => ({}) } as never);
		const updateOne = jest.fn().mockResolvedValue({});
		Object.defineProperty(model, 'updateOne', { value: updateOne });
		const { joinedAt, stateKey: _, ...sticky } = { ...membership, mode: 'matrix_2_0' as const };

		await model.upsertRemote({ ...sticky, joinedAt });

		expect(updateOne).toHaveBeenCalledTimes(1);
		expect(updateOne).toHaveBeenCalledWith(
			{ mrid: '!room:remote', userId: '@bob:remote', mode: 'matrix_2_0', local: false, memberId: 'join-2' },
			{ $set: { ...sticky, local: false }, $setOnInsert: { joinedAt } },
			{ upsert: true },
		);
	});
});

describe("MatrixRTCMembershipsRaw: this server's members, on any instance", () => {
	const now = new Date('2026-08-01T12:00:00Z');

	const setupWrites = (result: Record<string, number> = { matchedCount: 1, modifiedCount: 1, deletedCount: 1 }) => {
		const model = new MatrixRTCMembershipsRaw({ collection: () => ({}) } as never);
		const updateOne = jest.fn().mockResolvedValue(result);
		const deleteOne = jest.fn().mockResolvedValue(result);
		const findOneAndUpdate = jest.fn().mockResolvedValue(null);
		const find = jest.fn().mockReturnValue({});
		const findOne = jest.fn().mockResolvedValue(null);
		Object.defineProperty(model, 'updateOne', { value: updateOne });
		Object.defineProperty(model, 'deleteOne', { value: deleteOne });
		Object.defineProperty(model, 'findOneAndUpdate', { value: findOneAndUpdate });
		Object.defineProperty(model, 'find', { value: find });
		Object.defineProperty(model, 'findOne', { value: findOne });

		return { model, updateOne, deleteOne, findOneAndUpdate, find, findOne };
	};

	const claim = {
		rid: 'room1',
		mrid: '!room:rc',
		slotId: 'm.call#ROOM',
		callId: 'call1',
		userId: '@alice:rc',
		uid: 'alice',
		local: true,
		deviceId: 'DEV',
		mode: 'compatibility',
		memberId: '@alice:rc:DEV',
		stateKey: '_@alice:rc_DEV_m.call',
		transport: { type: 'livekit', serviceUrl: 'https://rc/jwt' },
		serverName: 'rc',
		livekitIdentity: '@alice:rc:DEV',
		pending: true,
		joinedAt: now,
		expiresAt: new Date(now.getTime() + 30_000),
	} as const;

	it('should hold one membership of this server per user and conference, leaving other servers alone', () => {
		const { model } = setupWrites();

		expect((model as unknown as { modelIndexes(): unknown[] }).modelIndexes()).toContainEqual({
			key: { callId: 1, uid: 1 },
			name: 'callId_1_uid_1_local',
			unique: true,
			partialFilterExpression: { local: true },
		});
	});

	it('should claim a membership by inserting it, or by taking the place of one that expired or whose leave was abandoned', async () => {
		const { model, findOneAndUpdate } = setupWrites();

		await model.claimLocal(claim, now);

		expect(findOneAndUpdate).toHaveBeenCalledWith(
			{ callId: 'call1', uid: 'alice', local: true, $or: [{ expiresAt: { $lte: now } }, { leavingUntil: { $lte: now } }] },
			{ $set: claim, $unset: { eventId: 1, hand: 1, notification: 1, refreshingUntil: 1, leavingUntil: 1 } },
			{ upsert: true, returnDocument: 'after' },
		);
	});

	it('should leave no state key behind when a sticky claim takes the place of a compatibility membership', async () => {
		const { model, findOneAndUpdate } = setupWrites();
		const { stateKey: _, ...rest } = claim;
		const sticky = { ...rest, mode: 'matrix_2_0', memberId: 'f3c1d2e4-member' } as const;

		await model.claimLocal(sticky, now);

		expect(findOneAndUpdate).toHaveBeenCalledWith(
			{ callId: 'call1', uid: 'alice', local: true, $or: [{ expiresAt: { $lte: now } }, { leavingUntil: { $lte: now } }] },
			{ $set: sticky, $unset: { eventId: 1, hand: 1, notification: 1, refreshingUntil: 1, leavingUntil: 1, stateKey: 1 } },
			{ upsert: true, returnDocument: 'after' },
		);
	});

	it('should count no claim as a member', async () => {
		const { model, find, findOne } = setupWrites();

		model.findActiveBySession('!room:rc', 'm.call#ROOM', now);
		model.findActiveByCallId('call1', now);
		await model.findOneActiveLocal('call1', 'alice', now);

		expect(find).toHaveBeenCalledWith({ mrid: '!room:rc', slotId: 'm.call#ROOM', expiresAt: { $gt: now }, pending: { $exists: false } });
		expect(find).toHaveBeenCalledWith({ callId: 'call1', expiresAt: { $gt: now }, pending: { $exists: false } });
		expect(findOne).toHaveBeenCalledWith(
			{
				callId: 'call1',
				uid: 'alice',
				local: true,
				expiresAt: { $gt: now },
				pending: { $exists: false },
				$or: [{ leavingUntil: { $exists: false } }, { leavingUntil: { $gt: now } }],
			},
			{ sort: { joinedAt: -1 } },
		);
	});

	it("should record the announcement of a claim only while it is still that device's", async () => {
		const { model, updateOne } = setupWrites({ modifiedCount: 0 });
		const announcement = { eventId: '$join', joinedAt: now, expiresAt: new Date(now.getTime() + 3_600_000) };

		await expect(model.setAnnouncedById('m1', 'DEV', announcement)).resolves.toBe(false);

		expect(updateOne).toHaveBeenCalledWith({ _id: 'm1', deviceId: 'DEV', pending: true }, { $set: announcement, $unset: { pending: 1 } });
	});

	it('should tell the one leave that removed a device', async () => {
		const { model, deleteOne } = setupWrites({ deletedCount: 0 });

		await expect(model.removeByIdAndDeviceId('m1', 'DEV')).resolves.toBe(false);

		expect(deleteOne).toHaveBeenCalledWith({ _id: 'm1', deviceId: 'DEV' });
	});

	it('should withdraw only a claim still waiting to be announced', async () => {
		const { model, deleteOne } = setupWrites();

		await expect(model.removeClaimById('m1', 'DEV')).resolves.toBe(true);

		expect(deleteOne).toHaveBeenCalledWith({ _id: 'm1', deviceId: 'DEV', pending: true });
	});

	it('should give the turn to announce a leave to one leave at a time, taking over one abandoned', async () => {
		const { model, updateOne } = setupWrites({ modifiedCount: 0 });
		const until = new Date(now.getTime() + 30_000);

		await expect(model.markLeavingById('m1', 'DEV', until, now)).resolves.toBe(false);

		expect(updateOne).toHaveBeenCalledWith(
			{
				_id: 'm1',
				deviceId: 'DEV',
				pending: { $exists: false },
				$or: [{ leavingUntil: { $exists: false } }, { leavingUntil: { $lte: now } }],
			},
			{ $set: { leavingUntil: until } },
		);
	});

	it('should give the turn to refresh only from the announcement read, when nobody holds it and the member is not leaving', async () => {
		const { model, updateOne } = setupWrites();
		const until = new Date(now.getTime() + 30_000);

		await expect(model.claimRefreshById('m1', '$join', until, now)).resolves.toBe(true);

		expect(updateOne).toHaveBeenCalledWith(
			{
				_id: 'm1',
				eventId: '$join',
				leavingUntil: { $exists: false },
				$or: [{ refreshingUntil: { $exists: false } }, { refreshingUntil: { $lte: now } }],
			},
			{ $set: { refreshingUntil: until } },
		);
	});

	it('should record a refresh and give up the turn, telling whether the device is still on record and not leaving', async () => {
		const { model, updateOne } = setupWrites({ matchedCount: 0 });
		const expiresAt = new Date(now.getTime() + 3_600_000);

		await expect(model.updateAnnouncementById('m1', 'DEV', { eventId: '$refresh', expiresAt })).resolves.toBe(false);

		expect(updateOne).toHaveBeenCalledWith(
			{ _id: 'm1', deviceId: 'DEV', leavingUntil: { $exists: false } },
			{ $set: { eventId: '$refresh', expiresAt }, $unset: { refreshingUntil: 1 } },
		);
	});

	it('should change a hand only from the state its caller saw', async () => {
		const { model, updateOne } = setupWrites();
		const hand = { eventId: '$hand2', raisedAt: now };

		await model.raiseHandById('m1', '$join', hand);
		await model.moveHandById('m1', '$hand', hand);
		await model.lowerHandById('m1', '$hand2');

		expect(updateOne.mock.calls).toEqual([
			[{ _id: 'm1', eventId: '$join', hand: { $exists: false } }, { $set: { hand } }],
			[{ '_id': 'm1', 'hand.eventId': '$hand' }, { $set: { hand } }],
			[{ '_id': 'm1', 'hand.eventId': '$hand2' }, { $unset: { hand: 1 } }],
		]);
	});

	// This server's members are always in the conference they joined, and moving one could break the one-per-user rule.
	it("should attach only other servers' memberships to a session's conference", async () => {
		const model = new MatrixRTCMembershipsRaw({ collection: () => ({}) } as never);
		const updateMany = jest.fn().mockResolvedValue({});
		Object.defineProperty(model, 'updateMany', { value: updateMany });

		await model.attachSessionToCall('!room:rc', 'm.call#ROOM', 'call2', now);

		expect(updateMany).toHaveBeenCalledWith(
			{ mrid: '!room:rc', slotId: 'm.call#ROOM', local: false, callId: { $ne: 'call2' }, expiresAt: { $gt: now } },
			{ $set: { callId: 'call2' } },
		);
	});
});
