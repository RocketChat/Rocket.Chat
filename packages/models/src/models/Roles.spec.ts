import type { Db } from 'mongodb';

import { RolesRaw } from './Roles';

const countDocuments = jest.fn();

const roles = new RolesRaw({
	collection: () => ({ countDocuments, createIndexes: jest.fn().mockResolvedValue(undefined) }),
} as unknown as Db);

describe('RolesRaw', () => {
	it('should count the roles among the given ids', async () => {
		countDocuments.mockResolvedValue(1);

		await expect(roles.countInIds(['admin', 'user'])).resolves.toBe(1);
		expect(countDocuments).toHaveBeenCalledWith({ _id: { $in: ['admin', 'user'] } });
	});
});
