import type { Db } from 'mongodb';

import { RoomsRaw } from './Rooms';

const find = jest.fn();

const rooms = new RoomsRaw({
	collection: () => ({ find, createIndexes: jest.fn().mockResolvedValue(undefined) }),
} as unknown as Db);

describe('RoomsRaw', () => {
	it('should query DM rooms by uids without nesting the array in $in', () => {
		rooms.findDMsByUids(['userA']);

		expect(find.mock.calls[0][0]).toEqual({
			uids: {
				$size: 2,
				$in: ['userA'],
			},
			t: 'd',
		});
	});
});
