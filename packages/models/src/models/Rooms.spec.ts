import type { Db } from 'mongodb';

import { RoomsRaw } from './Rooms';

// `Rooms` imports `..`, whose barrel pulls in every model and cycles back here.
jest.mock('..', () => ({ getCollectionName: (name: string) => name }));

const db = { collection: () => ({ createIndexes: jest.fn().mockResolvedValue(undefined) }) } as unknown as Db;

describe('removeUsersFromE2EEQueueByRoomId', () => {
	it('reports the removal when other users stay in the queue', async () => {
		const model = new RoomsRaw(db);
		const updateMany = jest.spyOn(model, 'updateMany');
		updateMany.mockResolvedValueOnce({ modifiedCount: 1 } as any);
		updateMany.mockResolvedValueOnce({ modifiedCount: 0 } as any);

		await expect(model.removeUsersFromE2EEQueueByRoomId('room', ['user'])).resolves.toMatchObject({ modifiedCount: 1 });
		expect(updateMany).toHaveBeenCalledTimes(2);
	});

	it('leaves the queue of a newer key alone', async () => {
		const model = new RoomsRaw(db);
		const updateMany = jest.spyOn(model, 'updateMany').mockResolvedValue({ modifiedCount: 0 } as any);

		await model.removeUsersFromE2EEQueueByRoomId('room', ['user'], 'old-key');

		expect(updateMany.mock.calls[0][0]).toMatchObject({ _id: 'room', e2eKeyId: 'old-key' });
	});
});

describe('updateGroupDMsRemovingUsernamesByUsername', () => {
	const updateMany = jest.fn();
	const modelDb = {
		collection: () => ({
			updateMany,
			createIndexes: jest.fn().mockResolvedValue(undefined),
		}),
	} as unknown as Db;

	const model = new RoomsRaw(modelDb);

	beforeEach(() => {
		updateMany.mockReset();
	});

	it('should pull username and userId and decrement usersCount', async () => {
		updateMany.mockResolvedValue({ acknowledged: true, modifiedCount: 1 });

		await model.updateGroupDMsRemovingUsernamesByUsername('john.doe', 'user123');

		expect(updateMany).toHaveBeenCalledWith(
			{
				t: 'd',
				usernames: 'john.doe',
				usersCount: { $gt: 2 },
			},
			{
				$pull: {
					usernames: 'john.doe',
					uids: 'user123',
				},
				$inc: {
					usersCount: -1,
				},
				$set: {
					_updatedAt: expect.any(Date),
				},
			},
		);
	});
});
