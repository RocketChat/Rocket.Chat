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

		expect(await model.acquireGuestHistoryWriteLeaseByToken('visitor-token', 'lease-one', new Date(1000))).toBe(false);
		expect(updateOne).toHaveBeenCalledWith(
			{ 'token': 'visitor-token', 'disabled': { $ne: true }, '__guestHistoryCleanup.active': { $ne: true } },
			{ $push: { '__guestHistoryCleanup.leases': { id: 'lease-one', expiresAt: new Date(1000) } } },
		);
	});

	it('allows cleanup to claim an idle visitor or take over an expired cleanup owner', async () => {
		const updateOne = jest.fn().mockResolvedValue({ acknowledged: true, modifiedCount: 1 });
		const model = makeModel(updateOne);
		const expiresAt = new Date(2000);
		const now = new Date(1000);

		expect(await model.beginGuestHistoryCleanupById('visitor-one', 'owner-one', expiresAt, now)).toBe(true);
		expect(updateOne).toHaveBeenCalledWith(
			{
				_id: 'visitor-one',
				disabled: { $ne: true },
				$or: [
					{ '__guestHistoryCleanup.active': { $ne: true } },
					{ '__guestHistoryCleanup.owner': { $exists: false } },
					{ '__guestHistoryCleanup.owner.expiresAt': { $lte: now } },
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

	it('removes expired writer leases and clears the cleanup state when cleanup ends', async () => {
		const updateOne = jest.fn().mockResolvedValue({ acknowledged: true, modifiedCount: 1 });
		const model = makeModel(updateOne);
		const now = new Date(1000);

		await model.removeExpiredGuestHistoryWriteLeasesById('visitor-one', now);
		await model.finishGuestHistoryCleanupById('visitor-one', 'owner-one');

		expect(updateOne).toHaveBeenNthCalledWith(
			1,
			{ '_id': 'visitor-one', '__guestHistoryCleanup.active': true },
			{ $pull: { '__guestHistoryCleanup.leases': { expiresAt: { $lte: now } } } },
		);
		expect(updateOne).toHaveBeenNthCalledWith(
			2,
			{ '_id': 'visitor-one', '__guestHistoryCleanup.owner.id': 'owner-one' },
			{ $unset: { __guestHistoryCleanup: 1 } },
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
