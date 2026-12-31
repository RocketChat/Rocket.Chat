import type { Db } from 'mongodb';

import { LivechatDepartmentRaw } from './LivechatDepartment';

const db = { collection: () => ({ createIndexes: jest.fn().mockResolvedValue(undefined) }) } as unknown as Db;

describe('LivechatDepartmentRaw.findNotArchived', () => {
	const model = new LivechatDepartmentRaw(db);

	afterEach(() => {
		jest.restoreAllMocks();
	});

	it('selects departments that are not archived, including those never archived', () => {
		const find = jest.spyOn(model, 'find').mockReturnValue({} as ReturnType<typeof model.find>);
		const options = { projection: { _id: 1 } };

		model.findNotArchived(options);

		expect(find).toHaveBeenCalledWith({ archived: { $ne: true } }, options);
	});
});
