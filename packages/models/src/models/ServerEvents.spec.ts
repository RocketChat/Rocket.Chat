// `BaseRaw` participates in a circular import that leaves it uninitialized when this module is loaded
// directly by jest. Only its constructor matters here, so it is stubbed out.
jest.mock('./BaseRaw', () => ({
	BaseRaw: class {
		constructor(
			public db: unknown,
			public name?: string,
		) {}
	},
}));

// oxlint-disable-next-line import-x/first -- must be registered before the module under test is loaded
import { ServerEventsRaw } from './ServerEvents';

describe('ServerEventsRaw.findAuditEventsByRoomIdInPeriod', () => {
	it('selects the events that name the room, as their room or their object, within the period (fmn-spiral-6 accounting R5)', () => {
		const find = jest.fn().mockReturnValue('cursor');
		const model = new ServerEventsRaw({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'find', { value: find });
		const start = new Date('2026-11-01T00:00:00.000Z');
		const end = new Date('2026-12-01T00:00:00.000Z');
		const options = { sort: { ts: 1 as const } };

		expect(model.findAuditEventsByRoomIdInPeriod('room-id', start, end, options)).toBe('cursor');

		expect(find).toHaveBeenCalledWith(
			{
				data: { $elemMatch: { 'key': { $in: ['room', 'object'] }, 'value._id': 'room-id' } },
				ts: { $gte: start, $lte: end },
			},
			options,
		);
	});
});
