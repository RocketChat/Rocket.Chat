import type { Db } from 'mongodb';

import { PermissionsRaw } from './Permissions';

const countDocuments = jest.fn();

const permissions = new PermissionsRaw({
	collection: () => ({ countDocuments, createIndexes: jest.fn().mockResolvedValue(undefined) }),
} as unknown as Db);

describe('PermissionsRaw', () => {
	it('should count the permissions among the given ids', async () => {
		countDocuments.mockResolvedValue(2);

		await expect(permissions.countInIds(['view-logs', 'manage-apps'])).resolves.toBe(2);
		expect(countDocuments).toHaveBeenCalledWith({ _id: { $in: ['view-logs', 'manage-apps'] } });
	});
});
