import { LivechatInquiryStatus } from '@rocket.chat/core-typings';
import type { Db } from 'mongodb';

import { LivechatInquiryRaw } from './LivechatInquiry';

describe('LivechatInquiryRaw.takeInquiry', () => {
	const updateOne = jest.fn();
	const db = { collection: () => ({ createIndexes: jest.fn().mockResolvedValue(undefined), updateOne }) } as unknown as Db;
	const model = new LivechatInquiryRaw(db);

	beforeEach(() => {
		updateOne.mockClear();
	});

	it('claims a queued inquiry only if it is still queued at write time', async () => {
		await model.takeInquiry('id');

		expect(updateOne).toHaveBeenCalledWith(
			{ _id: 'id', status: LivechatInquiryStatus.QUEUED },
			expect.objectContaining({ $set: expect.objectContaining({ status: LivechatInquiryStatus.TAKEN }) }),
		);
	});

	it('checks the queue lock as well as the status', async () => {
		const lockedAt = new Date();
		await model.takeInquiry('id', lockedAt);

		expect(updateOne).toHaveBeenCalledWith({ _id: 'id', status: LivechatInquiryStatus.QUEUED, lockedAt }, expect.anything());
	});

	it.each([LivechatInquiryStatus.READY, LivechatInquiryStatus.TAKEN])(
		'allows assignment from %s when the status still matches',
		async (status) => {
			await model.takeInquiry('id', undefined, status);

			expect(updateOne).toHaveBeenCalledWith({ _id: 'id', status }, expect.anything());
		},
	);
});
