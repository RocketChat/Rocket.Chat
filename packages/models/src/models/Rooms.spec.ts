import type { Db } from 'mongodb';

import { RoomsRaw } from './Rooms';

// `Rooms` imports `..`, whose barrel pulls in every model and cycles back here.
jest.mock('..', () => ({
	getCollectionName: (name: string) => name,
}));

const findOne = jest.fn().mockResolvedValue(null);
const db = { collection: () => ({ createIndexes: jest.fn().mockResolvedValue(undefined), findOne }) } as unknown as Db;

describe('findOneByNameAndType', () => {
	const model = new RoomsRaw(db);

	beforeEach(() => findOne.mockClear());

	it('should match a single room type', async () => {
		await model.findOneByNameAndType('general', 'c');

		expect(findOne.mock.calls[0][0]).toMatchObject({ t: 'c', name: 'general' });
	});

	it('should match any of several room types', async () => {
		await model.findOneByNameAndType('general', ['c', 'p']);

		expect(findOne.mock.calls[0][0]).toMatchObject({ t: { $in: ['c', 'p'] }, name: 'general' });
	});
});
