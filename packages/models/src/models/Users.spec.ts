import type { UpdateOptions } from 'mongodb';

import { UsersRaw } from './Users';

jest.mock('../index', () => ({ Rooms: {}, Subscriptions: {} }));
jest.mock('@rocket.chat/core-typings', () => ({ ILivechatAgentStatus: {}, UserStatus: {} }), { virtual: true });

describe('UsersRaw.removeRoomByRoomIds', () => {
	it('forwards update options to the user cache database update', async () => {
		const updateMany = jest.fn().mockResolvedValue({ acknowledged: true, modifiedCount: 1 });
		const model = Object.create(UsersRaw.prototype) as UsersRaw;
		Object.defineProperty(model, 'updateMany', { value: updateMany });
		const options = { session: {} } as UpdateOptions;

		await model.removeRoomByRoomIds(['room-one'], options);

		expect(updateMany).toHaveBeenCalledWith(
			{ __rooms: { $in: ['room-one'] } },
			{
				$pullAll: { __rooms: ['room-one'] },
				$unset: { 'roomRolePriorities.room-one': '' },
			},
			options,
		);
	});
});
