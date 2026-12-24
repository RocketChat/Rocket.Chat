import type { Db } from 'mongodb';

import { UploadsRaw } from './Uploads';

const updateOne = jest.fn().mockResolvedValue({ modifiedCount: 1 });
const find = jest.fn();

const uploads = new UploadsRaw({
	collection: () => ({ createIndexes: jest.fn().mockResolvedValue(undefined), updateOne, find }),
} as unknown as Db);

describe('UploadsRaw', () => {
	it('should make an upload expire right away', async () => {
		await uploads.expireById('upload1');

		expect(updateOne.mock.calls[0][0]).toEqual({ _id: 'upload1' });
		expect(updateOne.mock.calls[0][1].$set.expiresAt.getTime()).toBeLessThanOrEqual(Date.now());
	});

	it('should find the uploads of every given room', async () => {
		find.mockReturnValueOnce({ toArray: async () => [{ _id: 'upload1' }] });

		await expect(uploads.findByRoomIds(['room1', 'room2'], { projection: { _id: 1 } }).toArray()).resolves.toEqual([{ _id: 'upload1' }]);

		expect(find.mock.calls[0][0]).toEqual({ rid: { $in: ['room1', 'room2'] } });
	});
});
