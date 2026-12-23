// `BaseRaw` participates in a circular import that leaves it uninitialized when this module is loaded
// directly by jest. Only its constructor matters here, so it is stubbed out.
jest.mock('./BaseRaw.js', () => ({
	BaseRaw: class {
		constructor(
			public db: unknown,
			public name?: string,
		) {}
	},
}));

// oxlint-disable-next-line import-x/first -- the BaseRaw mock above has to come first
import { VideoConferenceStatus } from '@rocket.chat/core-typings';

// oxlint-disable-next-line import-x/first -- must be registered before the module under test is loaded
import { VideoConferenceRaw } from './VideoConference.js';

const member = { _id: 'user-1', username: 'user.one', name: 'User One', avatarETag: 'etag' };

/**
 * These assert the *shape* of the update sent to Mongo rather than its effect, which is the level the bug
 * these methods exist to prevent lives at: `$addToSet` on a whole document silently appends a second entry
 * once the first one has been mutated, and the guard that prevents it has to be in the query.
 */
const setupModel = () => {
	const updateOne = jest.fn().mockResolvedValue({});
	const findOneAndUpdate = jest.fn().mockResolvedValue(null);
	const model = new VideoConferenceRaw({ collection: () => ({}) } as never);
	Object.defineProperty(model, 'updateOne', { value: updateOne });
	Object.defineProperty(model, 'findOneAndUpdate', { value: findOneAndUpdate });

	return { model, updateOne, findOneAndUpdate };
};

describe('VideoConferenceRaw.addMemberById', () => {
	it('should guard on the member not already being present, in the query', async () => {
		const { model, updateOne } = setupModel();

		await model.addMemberById('call-1', member);

		const [query] = updateOne.mock.calls[0];
		expect(query).toEqual({ '_id': 'call-1', 'users._id': { $ne: 'user-1' } });
	});

	// `$addToSet` compares entire documents, so it stops de-duplicating the moment an entry can be mutated.
	it('should push rather than add-to-set', async () => {
		const { model, updateOne } = setupModel();

		await model.addMemberById('call-1', member);

		const [, update] = updateOne.mock.calls[0];
		expect(update).toHaveProperty('$push');
		expect(update).not.toHaveProperty('$addToSet');
	});

	it('should default a new member to not joined', async () => {
		const { model, updateOne } = setupModel();

		await model.addMemberById('call-1', member);

		expect(updateOne.mock.calls[0][1].$push.users).toMatchObject({ _id: 'user-1', joined: false });
	});

	it('should omit joinedAt when there is none, rather than storing undefined', async () => {
		const { model, updateOne } = setupModel();

		await model.addMemberById('call-1', member);

		expect(updateOne.mock.calls[0][1].$push.users).not.toHaveProperty('joinedAt');
	});
});

describe('VideoConferenceRaw.setUserJoinedById', () => {
	it('should mutate the matching entry in place via arrayFilters', async () => {
		const { model, updateOne } = setupModel();
		const joinedAt = new Date('2026-08-01T10:00:00Z');

		await model.setUserJoinedById('call-1', 'user-1', joinedAt);

		const [query, update, options] = updateOne.mock.calls[0];
		expect(query).toEqual({ _id: 'call-1' });
		expect(update.$set).toEqual({
			'users.$[user].joined': true,
			'users.$[user].joinedAt': joinedAt,
			'users.$[user].lastSeenAt': joinedAt,
		});
		expect(options).toEqual({ arrayFilters: [{ 'user._id': 'user-1' }] });
	});

	it('should record where a member of another server publishes in the same write', async () => {
		const { model, updateOne } = setupModel();
		const joinedAt = new Date('2026-08-01T10:00:00Z');
		const federation = { serverName: 'remote', transport: 't', livekitIdentity: '@bob:remote:DEV', local: false };

		await model.setUserJoinedById('call-1', 'user-1', joinedAt, federation);

		expect(updateOne.mock.calls[0][1].$set).toEqual({
			'users.$[user].joined': true,
			'users.$[user].joinedAt': joinedAt,
			'users.$[user].lastSeenAt': joinedAt,
			'users.$[user].federation': federation,
		});
	});

	// An earlier departure left in place would report the member as gone while they're on the call, and could
	// end the call under them once presence is what decides that.
	it('should clear an earlier departure, since rejoining contradicts it', async () => {
		const { model, updateOne } = setupModel();

		await model.setUserJoinedById('call-1', 'user-1');

		expect(updateOne.mock.calls[0][1].$unset).toEqual({
			'users.$[user].leftAt': 1,
			'users.$[user].leftReason': 1,
			'users.$[user].ringingAt': 1,
		});
	});
});

describe('VideoConferenceRaw.renewUserPresenceById', () => {
	it('should stamp the lease on the matching entry via arrayFilters, reading the entry as it stood before', async () => {
		const { model, findOneAndUpdate } = setupModel();
		const lastSeenAt = new Date('2026-08-01T10:00:00Z');

		await model.renewUserPresenceById('call-1', 'user-1', lastSeenAt);

		const [, update, options] = findOneAndUpdate.mock.calls[0];
		expect(update.$set).toEqual({ 'users.$[user].lastSeenAt': lastSeenAt });
		expect(options).toMatchObject({ arrayFilters: [{ 'user._id': 'user-1' }], returnDocument: 'before' });
	});

	// A lease we gave up on while the window was in fact alive was simply wrong, and the window still talking to
	// us is the correction — otherwise a member evicted during an outage would stay evicted for the whole call.
	it('should undo a departure that was only inferred', async () => {
		const { model, findOneAndUpdate } = setupModel();

		await model.renewUserPresenceById('call-1', 'user-1');

		expect(findOneAndUpdate.mock.calls[0][1].$unset).toEqual({ 'users.$[user].leftAt': 1, 'users.$[user].leftReason': 1 });
	});

	// The guards have to be in the query, because that is the only part of an update that can be conditional: a
	// heartbeat still in flight behind someone who chose to leave must not put them back in the call, and the
	// final heartbeat of a window whose lease expiry ended the call must not regenerate a member inside an ENDED
	// conference.
	it('should refuse a reported leave and an ended call, in the query', async () => {
		const { model, findOneAndUpdate } = setupModel();

		await model.renewUserPresenceById('call-1', 'user-1', new Date(), ['timeout']);

		const [query] = findOneAndUpdate.mock.calls[0];
		expect(query).toEqual({
			_id: 'call-1',
			endedAt: { $exists: false },
			users: { $elemMatch: { _id: 'user-1', $or: [{ leftAt: { $exists: false } }, { leftReason: { $in: ['timeout'] } }] } },
		});
	});

	// The answer is decided in the same atomic step as the write: what the entry said *before* the renewal
	// cleared it is the only evidence of whether anything was revived.
	it('should report a revival from the before-document, and null when nothing matched', async () => {
		const { model, findOneAndUpdate } = setupModel();

		findOneAndUpdate.mockResolvedValueOnce({
			rid: 'room-1',
			providerName: 'test',
			users: [{ _id: 'user-1', leftAt: new Date('2026-08-01T10:00:00Z'), leftReason: 'timeout' }],
		});
		expect(await model.renewUserPresenceById('call-1', 'user-1')).toEqual({
			revived: true,
			joined: true,
			rid: 'room-1',
			providerName: 'test',
		});

		findOneAndUpdate.mockResolvedValueOnce({ rid: 'room-1', providerName: 'test', users: [{ _id: 'user-1' }] });
		expect(await model.renewUserPresenceById('call-1', 'user-1')).toEqual({
			revived: false,
			joined: true,
			rid: 'room-1',
			providerName: 'test',
		});

		findOneAndUpdate.mockResolvedValueOnce({ rid: 'room-1', providerName: 'test', users: [{ _id: 'user-1', joined: false }] });
		expect(await model.renewUserPresenceById('call-1', 'user-1')).toEqual({
			revived: false,
			joined: false,
			rid: 'room-1',
			providerName: 'test',
		});

		findOneAndUpdate.mockResolvedValueOnce(null);
		expect(await model.renewUserPresenceById('call-1', 'user-1')).toBeNull();
	});
});

describe('VideoConferenceRaw.setUserLeftById', () => {
	it('should mutate the matching entry in place via arrayFilters', async () => {
		const { model, updateOne } = setupModel();
		const leftAt = new Date('2026-08-01T10:00:00Z');

		await model.setUserLeftById('call-1', 'user-1', leftAt);

		const [query, update, options] = updateOne.mock.calls[0];
		expect(query).toEqual({ _id: 'call-1' });
		expect(update.$set).toEqual({ 'users.$[user].leftAt': leftAt });
		expect(options).toEqual({ arrayFilters: [{ 'user._id': 'user-1' }] });
	});

	// Leaving is not un-joining: the member keeps their place in the call's history and can rejoin.
	it('should leave joined and declined alone', async () => {
		const { model, updateOne } = setupModel();

		await model.setUserLeftById('call-1', 'user-1');

		const keys = Object.keys(updateOne.mock.calls[0][1].$set);
		expect(keys).toEqual(['users.$[user].leftAt']);
	});

	// How the departure was learned is only worth writing when there is something to say. An absent reason reads
	// as reported, which is what every entry written before presence leases existed was.
	it('should record how the departure was learned, only when told', async () => {
		const { model, updateOne } = setupModel();

		// `toHaveProperty` reads a dotted string as a path, and every key here is a dotted Mongo field.
		await model.setUserLeftById('call-1', 'user-1', new Date(), 'timeout');
		expect(updateOne.mock.calls[0][1].$set['users.$[user].leftReason']).toBe('timeout');

		await model.setUserLeftById('call-1', 'user-1', new Date());
		expect(Object.keys(updateOne.mock.calls[1][1].$set)).not.toContain('users.$[user].leftReason');
	});

	// A reported departure has to erase a leftover inferred one, or a stale heartbeat could still revive it:
	// `renewUserPresenceById` treats an inferred reason as permission to undo the departure.
	it('should clear a previously inferred reason when the departure is reported', async () => {
		const { model, updateOne } = setupModel();

		await model.setUserLeftById('call-1', 'user-1', new Date());
		expect(updateOne.mock.calls[0][1].$unset).toEqual({ 'users.$[user].leftReason': 1 });

		await model.setUserLeftById('call-1', 'user-1', new Date(), 'timeout');
		expect(updateOne.mock.calls[1][1]).not.toHaveProperty('$unset');
	});
});

describe('VideoConferenceRaw.setUserDeclinedById', () => {
	it('should mutate the matching entry in place via arrayFilters', async () => {
		const { model, updateOne } = setupModel();
		const declinedAt = new Date('2026-08-01T10:00:00Z');

		await model.setUserDeclinedById('call-1', 'user-1', declinedAt);

		const [query, update, options] = updateOne.mock.calls[0];
		expect(query).toEqual({ _id: 'call-1' });
		expect(update).toEqual({ $set: { 'users.$[user].declined': true, 'users.$[user].declinedAt': declinedAt } });
		expect(options).toEqual({ arrayFilters: [{ 'user._id': 'user-1' }] });
	});

	// Declining must not clear `joined`: a member can dismiss the ring and join later.
	it('should not touch the joined flag', async () => {
		const { model, updateOne } = setupModel();

		await model.setUserDeclinedById('call-1', 'user-1');

		expect(Object.keys(updateOne.mock.calls[0][1].$set)).not.toContain('users.$[user].joined');
	});
});

describe('VideoConferenceRaw federated finders', () => {
	const setupFinders = () => {
		const find = jest.fn().mockReturnValue({});
		const findOne = jest.fn().mockResolvedValue(null);
		const model = new VideoConferenceRaw({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'find', { value: find });
		Object.defineProperty(model, 'findOne', { value: findOne });
		return { model, find, findOne };
	};

	// Naming the live statuses is what makes the partial status index eligible.
	const open = { status: { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] }, endedAt: { $exists: false } };

	it('should list only open conferences that mirror a federated room', () => {
		const { model, find } = setupFinders();

		model.findActiveFederated({ projection: { federation: 1 } });

		expect(find).toHaveBeenCalledWith({ ...open, 'federation.mrid': { $exists: true } }, { projection: { federation: 1 } });
	});

	it('should find the open conference of one session, with the order the caller asks for', async () => {
		const { model, findOne } = setupFinders();

		await model.findOneActiveByFederationSession('!room:remote', 'm.call#ROOM', { sort: { createdAt: -1 } });

		expect(findOne).toHaveBeenCalledWith(
			{ ...open, 'federation.mrid': '!room:remote', 'federation.slotId': 'm.call#ROOM' },
			{ sort: { createdAt: -1 } },
		);
	});
});

describe('VideoConferenceRaw one running conference per federated session', () => {
	const live = { $in: [VideoConferenceStatus.CALLING, VideoConferenceStatus.STARTED] };

	it('should keep the database from holding two running conferences of one session, and nothing else', () => {
		const model = new VideoConferenceRaw({ collection: () => ({}) } as never);

		const indexes = (model as unknown as { modelIndexes(): Record<string, unknown>[] }).modelIndexes();

		expect(indexes).toContainEqual({
			key: { 'federation.mrid': 1, 'federation.slotId': 1 },
			unique: true,
			partialFilterExpression: { 'status': live, 'federation.mrid': { $exists: true } },
		});
	});

	// The unique index can only tell running conferences by their status, which an ending through an app may leave behind.
	it('should give ended conferences of the session that kept a running status the ended one', async () => {
		const model = new VideoConferenceRaw({ collection: () => ({}) } as never);
		const updateMany = jest.fn().mockResolvedValue({ modifiedCount: 1 });
		Object.defineProperty(model, 'updateMany', { value: updateMany });

		await expect(model.setEndedStatusOfEndedByFederationSession('!room:remote', 'm.call#ROOM')).resolves.toBe(true);

		expect(updateMany).toHaveBeenCalledWith(
			{ 'federation.mrid': '!room:remote', 'federation.slotId': 'm.call#ROOM', 'status': live, 'endedAt': { $exists: true } },
			{ $set: { status: VideoConferenceStatus.ENDED } },
		);
	});

	it('should say when there was none', async () => {
		const model = new VideoConferenceRaw({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'updateMany', { value: jest.fn().mockResolvedValue({ modifiedCount: 0 }) });

		await expect(model.setEndedStatusOfEndedByFederationSession('!room:remote', 'm.call#ROOM')).resolves.toBe(false);
	});
});

describe('VideoConferenceRaw.setMemberFederationById', () => {
	// The write stamps `_updatedAt`, so only the query can keep an identical entry from counting as modified.
	it('should set the federation of the matching member only when their entry differs', async () => {
		const { model, updateOne } = setupModel();
		const federation = { serverName: 'remote', transport: 't', livekitIdentity: '@bob:remote:DEV', local: false };

		await model.setMemberFederationById('call-1', 'user-1', federation);

		expect(updateOne).toHaveBeenCalledWith(
			{ _id: 'call-1', users: { $elemMatch: { _id: 'user-1', federation: { $ne: federation } } } },
			{ $set: { 'users.$.federation': federation } },
		);
	});
});

describe('VideoConferenceRaw.setUserJoinedInOngoingCallById', () => {
	it('should join the member only while the call has not ended, in the query, with the same update', async () => {
		const { model, updateOne } = setupModel();
		const joinedAt = new Date('2026-08-01T12:00:00Z');
		updateOne.mockResolvedValue({ matchedCount: 1 });

		await expect(model.setUserJoinedInOngoingCallById('call-1', 'user-1', joinedAt)).resolves.toBe(true);
		await model.setUserJoinedById('call-1', 'user-1', joinedAt);

		const [[query, update, options], [, plainUpdate]] = updateOne.mock.calls;
		expect(query).toEqual({ _id: 'call-1', endedAt: { $exists: false } });
		expect(update).toEqual(plainUpdate);
		expect(options).toEqual({ arrayFilters: [{ 'user._id': 'user-1' }] });
	});

	it('should tell an ended call apart', async () => {
		const { model, updateOne } = setupModel();
		updateOne.mockResolvedValue({ matchedCount: 0 });

		await expect(model.setUserJoinedInOngoingCallById('call-1', 'user-1')).resolves.toBe(false);
	});
});

describe('VideoConferenceRaw.setEndedIfEmptyById', () => {
	it('should end the call only while nobody is in it, in the query', async () => {
		const { model, updateOne } = setupModel();
		const endedAt = new Date('2026-08-01T12:00:00Z');
		updateOne.mockResolvedValue({ modifiedCount: 1 });

		await expect(model.setEndedIfEmptyById('call-1', endedAt)).resolves.toBe(true);

		expect(updateOne).toHaveBeenCalledWith(
			{
				_id: 'call-1',
				endedAt: { $exists: false },
				users: { $not: { $elemMatch: { $or: [{ joined: { $ne: false }, leftAt: null }] } } },
			},
			{ $set: { endedAt, status: VideoConferenceStatus.ENDED } },
		);
	});

	it('should also keep a call someone left after the given time', async () => {
		const { model, updateOne } = setupModel();
		const leftBefore = new Date('2026-08-01T11:59:50Z');
		updateOne.mockResolvedValue({ modifiedCount: 0 });

		await expect(model.setEndedIfEmptyById('call-1', new Date(), leftBefore)).resolves.toBe(false);

		expect(updateOne.mock.calls[0][0].users).toEqual({
			$not: { $elemMatch: { $or: [{ joined: { $ne: false }, leftAt: null }, { leftAt: { $gt: leftBefore } }] } },
		});
	});
});
