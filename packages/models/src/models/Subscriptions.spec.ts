import type { Db } from 'mongodb';

import { SubscriptionsRaw } from './Subscriptions';

const updateMany = jest.fn();
const subscriptions = new SubscriptionsRaw({
	collection: () => ({ updateMany, createIndexes: jest.fn().mockResolvedValue(undefined) }),
} as unknown as Db);

describe('SubscriptionsRaw.updateNameAndAlertByRoomId', () => {
	beforeEach(() => updateMany.mockReset().mockResolvedValue({ acknowledged: true, modifiedCount: 1 }));

	it('preserves both true and false alerts when alerting is disabled', async () => {
		const existingSubscriptions = [{ alert: true }, { alert: false }];

		await subscriptions.updateNameAndAlertByRoomId('room-id', 'new-name', 'New name', false);

		const update = updateMany.mock.calls[0][1];
		for (const subscription of existingSubscriptions) {
			Object.assign(subscription, update.$set);
		}

		expect(existingSubscriptions.map(({ alert }) => alert)).toEqual([true, false]);
		expect(update.$set).not.toHaveProperty('alert');
	});

	it('sets the alert when alerting is enabled', async () => {
		await subscriptions.updateNameAndAlertByRoomId('room-id', 'new-name', 'New name', true);

		expect(updateMany.mock.calls[0][1].$set).toHaveProperty('alert', true);
	});

	it('keeps the previous behavior when the alert argument is omitted', async () => {
		await subscriptions.updateNameAndAlertByRoomId('room-id', 'new-name', 'New name');

		expect(updateMany.mock.calls[0][1].$set).toHaveProperty('alert', true);
	});
});
