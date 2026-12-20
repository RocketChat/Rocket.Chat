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
