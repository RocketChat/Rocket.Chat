import { LivechatVisitorsRaw } from './LivechatVisitors';

jest.mock('../index', () => ({ Settings: {} }));

describe('LivechatVisitorsRaw guest history write fencing', () => {
	const makeModel = (updateOne: jest.Mock, findOne = jest.fn()) => {
		const model = Object.create(LivechatVisitorsRaw.prototype) as LivechatVisitorsRaw;
		Object.defineProperty(model, 'updateOne', { value: updateOne });
		Object.defineProperty(model, 'findOne', { value: findOne });
		return model;
	};

	it('atomically refuses new writer leases after cleanup closes the gate', async () => {
		const updateOne = jest.fn().mockResolvedValue({ acknowledged: true, modifiedCount: 0 });
		const model = makeModel(updateOne);

		expect(await model.acquireGuestHistoryWriteLeaseByToken('visitor-token', { id: 'lease-one', expiresAt: new Date(1000) })).toBe(false);
		expect(updateOne).toHaveBeenCalledWith(
			{ 'token': 'visitor-token', 'disabled': { $ne: true }, '__guestHistoryCleanup.active': { $ne: true } },
			{ $push: { '__guestHistoryCleanup.leases': { id: 'lease-one', expiresAt: new Date(1000) } } },
		);
	});

	it('allows takeover of an expired owner only before destructive cleanup starts', async () => {
		const updateOne = jest.fn().mockResolvedValue({ acknowledged: true, modifiedCount: 1 });
		const model = makeModel(updateOne);
		const expiresAt = new Date(2000);
		const now = new Date(1000);

		expect(await model.beginGuestHistoryCleanupById('visitor-one', { id: 'owner-one', expiresAt }, now)).toBe(true);
		expect(updateOne).toHaveBeenCalledWith(
			{
				_id: 'visitor-one',
				disabled: { $ne: true },
				$or: [
					{ '__guestHistoryCleanup.active': { $ne: true } },
					{ '__guestHistoryCleanup.owner': { $exists: false } },
					{ '__guestHistoryCleanup.owner.expiresAt': { $lte: now }, '__guestHistoryCleanup.owner.sweeping': { $ne: true } },
				],
			},
			{
				$set: {
					'__guestHistoryCleanup.active': true,
					'__guestHistoryCleanup.owner': { id: 'owner-one', expiresAt },
				},
			},
		);
	});

	it('claims the sweep only for the current owner after all writers have left', async () => {
		const updateOne = jest.fn().mockResolvedValue({ modifiedCount: 1 });
		const model = makeModel(updateOne);
		expect(await model.startGuestHistorySweepById('visitor-one', 'owner-one')).toBe(true);
		expect(updateOne).toHaveBeenCalledWith(
			{ '_id': 'visitor-one', '__guestHistoryCleanup.owner.id': 'owner-one', '__guestHistoryCleanup.leases.0': { $exists: false } },
			{ $set: { '__guestHistoryCleanup.owner.sweeping': true } },
		);
	});

	it('only releases confirmed abandoned leases that are still expired under the same cleanup owner', async () => {
		const updateOne = jest.fn().mockResolvedValue({ matchedCount: 1 });
		const model = makeModel(updateOne);
		const now = new Date(1000);

		expect(await model.releaseAbandonedGuestHistoryWritersById('visitor-one', 'owner-one', ['writer-one'], now)).toBe(true);
		expect(updateOne).toHaveBeenCalledWith(
			{ '_id': 'visitor-one', '__guestHistoryCleanup.owner.id': 'owner-one' },
			{ $pull: { '__guestHistoryCleanup.leases': { id: { $in: ['writer-one'] }, expiresAt: { $lte: now } } } },
		);
	});

	it('checks the old owner id and expiry again when replacing a dead sweep owner', async () => {
		const updateOne = jest.fn().mockResolvedValue({ modifiedCount: 0 });
		const model = makeModel(updateOne);
		const now = new Date(1000);
		const owner = { id: 'new-owner', expiresAt: new Date(2000) };
		expect(await model.beginGuestHistoryCleanupById('visitor-one', owner, now, 'old-owner')).toBe(false);
		expect(updateOne.mock.calls[0][0].$or).toContainEqual({
			'__guestHistoryCleanup.owner.id': 'old-owner',
			'__guestHistoryCleanup.owner.expiresAt': { $lte: now },
		});
	});

	it('only lets the current cleanup owner disable a visitor with no remaining writers', async () => {
		const updateOne = jest.fn();
		const model = makeModel(updateOne);

		await model.disableById('visitor-one', 'owner-one');
		expect(updateOne).toHaveBeenCalledWith(
			{ '_id': 'visitor-one', '__guestHistoryCleanup.owner.id': 'owner-one', '__guestHistoryCleanup.leases.0': { $exists: false } },
			{ $set: { disabled: true }, $unset: expect.objectContaining({ __guestHistoryCleanup: 1 }) },
		);
	});

	it('releases a failed cleanup owner while keeping the gate active for a safe retry', async () => {
		const updateOne = jest.fn().mockResolvedValue({ acknowledged: true, modifiedCount: 1 });
		const model = makeModel(updateOne);

		await model.releaseGuestHistoryCleanupOwnerById('visitor-one', 'owner-one');

		expect(updateOne).toHaveBeenCalledWith(
			{ '_id': 'visitor-one', '__guestHistoryCleanup.owner.id': 'owner-one' },
			{ $unset: { '__guestHistoryCleanup.owner': 1 } },
		);
	});
});
