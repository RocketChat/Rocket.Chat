import type { Db } from 'mongodb';

import { SubscriptionsRaw } from './Subscriptions';

const updateMany = jest.fn();
const subscriptions = new SubscriptionsRaw({
	collection: () => ({ updateMany, createIndexes: jest.fn().mockResolvedValue(undefined) }),
} as unknown as Db);

describe('SubscriptionsRaw.updateNameAndAlertByRoomId', () => {
	beforeEach(() => updateMany.mockReset().mockResolvedValue({ acknowledged: true, modifiedCount: 1 }));

	it('updates name and fname without overwriting alert when false', async () => {
		await subscriptions.updateNameAndAlertByRoomId('room-id', 'new-name', 'New name', false);

		const [filter, update] = updateMany.mock.calls[0];
		expect(filter).toEqual({ rid: 'room-id' });
		expect(update.$set.name).toBe('new-name');
		expect(update.$set.fname).toBe('New name');
		expect(update.$set).not.toHaveProperty('alert');
	});

	it('sets alert to true when true', async () => {
		await subscriptions.updateNameAndAlertByRoomId('room-id', 'new-name', 'New name', true);

		const [filter, update] = updateMany.mock.calls[0];
		expect(filter).toEqual({ rid: 'room-id' });
		expect(update.$set.alert).toBe(true);
	});

	it('sets alert to true when the fourth argument is omitted', async () => {
		await subscriptions.updateNameAndAlertByRoomId('room-id', 'new-name', 'New name');

		const [filter, update] = updateMany.mock.calls[0];
		expect(filter).toEqual({ rid: 'room-id' });
		expect(update.$set.alert).toBe(true);
	});
});
