import type { ClientSession } from 'mongodb';

import { Rooms, Users } from '../index';
import { SubscriptionsRaw } from './Subscriptions';

jest.mock('../index', () => ({
	Rooms: { incUsersCountByIds: jest.fn() },
	Users: { removeRoomByRoomIds: jest.fn() },
}));

const mockDeleteMany = jest.fn();

const getModel = (): SubscriptionsRaw => {
	const model = Object.create(SubscriptionsRaw.prototype) as SubscriptionsRaw;
	Object.defineProperty(model, 'deleteMany', { value: mockDeleteMany });
	return model;
};

describe('SubscriptionsRaw.removeByRoomIds', () => {
	beforeEach(() => {
		mockDeleteMany.mockReset().mockResolvedValue({ acknowledged: true, deletedCount: 0 });
		jest
			.mocked(Rooms.incUsersCountByIds)
			.mockReset()
			.mockResolvedValue({ acknowledged: true, modifiedCount: 1 } as any);
		jest
			.mocked(Users.removeRoomByRoomIds)
			.mockReset()
			.mockResolvedValue({ acknowledged: true, modifiedCount: 1 } as any);
	});

	it('decrements usersCount by subscriptions actually deleted by concurrent cleanup calls', async () => {
		const remainingByRoom = new Map([
			['room-one', 2],
			['room-two', 1],
		]);
		mockDeleteMany.mockImplementation(async ({ rid }: { rid: string }) => {
			const deletedCount = remainingByRoom.get(rid) || 0;
			remainingByRoom.set(rid, 0);
			return { acknowledged: true, deletedCount };
		});
		const model = getModel();

		await Promise.all([model.removeByRoomIds(['room-one', 'room-two']), model.removeByRoomIds(['room-one', 'room-two'])]);

		const decrementedCount = jest.mocked(Rooms.incUsersCountByIds).mock.calls.reduce((count, [, decrement]) => count - (decrement || 0), 0);
		expect(decrementedCount).toBe(3);
		expect(Users.removeRoomByRoomIds).toHaveBeenCalledTimes(2);
	});

	it('keeps user room references for room deletions that fail', async () => {
		mockDeleteMany.mockImplementation(async ({ rid }: { rid: string }) => {
			if (rid === 'room-two') {
				throw new Error('room delete failed');
			}
			return { acknowledged: true, deletedCount: 2 };
		});

		await expect(getModel().removeByRoomIds(['room-one', 'room-two'])).rejects.toThrow('room delete failed');

		expect(Users.removeRoomByRoomIds).toHaveBeenCalledTimes(1);
		expect(Users.removeRoomByRoomIds).toHaveBeenCalledWith(['room-one'], { session: undefined });
	});

	it('forwards the session to subscription deletion, room count updates, and user cache updates', async () => {
		const session = {} as ClientSession;
		const onTrash = jest.fn();
		const subscription = { _id: 'sub-one', rid: 'room-one' };
		mockDeleteMany.mockImplementation(async (_filter, options) => {
			options?.onTrash?.(subscription);
			return { acknowledged: true, deletedCount: 1 };
		});

		await getModel().removeByRoomIds(['room-one'], { session, onTrash });

		expect(mockDeleteMany).toHaveBeenCalledWith({ rid: 'room-one' }, { session, onTrash });
		expect(Rooms.incUsersCountByIds).toHaveBeenCalledWith(['room-one'], -1, { session });
		expect(Users.removeRoomByRoomIds).toHaveBeenCalledWith(['room-one'], { session });
		expect(onTrash).toHaveBeenCalledWith(subscription);
	});
});
