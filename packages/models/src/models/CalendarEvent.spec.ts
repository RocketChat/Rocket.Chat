import type { Db } from 'mongodb';

import { CalendarEventRaw } from './CalendarEvent';

jest.mock('..', () => ({
	getCollectionName: (name: string) => name,
	UpdaterImpl: class {},
}));

const find = jest.fn();
const db = { collection: () => ({ createIndexes: jest.fn().mockResolvedValue(undefined), find }) } as unknown as Db;

describe('findByUserIdAndDate', () => {
	const model = new CalendarEventRaw(db);

	beforeEach(() => find.mockClear());

	it.each([
		[0, '2026-08-31T00:00:00.000Z', '2026-09-01T00:00:00.000Z'],
		[-4, '2026-08-31T04:00:00.000Z', '2026-09-01T04:00:00.000Z'],
		[5.5, '2026-08-30T18:30:00.000Z', '2026-08-31T18:30:00.000Z'],
	] as const)('uses the local day boundaries for UTC offset %s', (utcOffset, start, end) => {
		model.findByUserIdAndDate('user', new Date('2026-08-31T09:47:31.250Z'), { utcOffset });

		expect(find).toHaveBeenCalledWith(
			{ uid: 'user', startTime: { $gte: new Date(start), $lt: new Date(end) } },
			{ sort: { startTime: 1 } },
		);
	});
});
