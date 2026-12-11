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

describe('ServerEventsRaw.findPaginatedXmppAuditEventsInPeriod', () => {
	const setUp = () => {
		const findPaginated = jest.fn().mockReturnValue('page');
		const model = new ServerEventsRaw({ collection: () => ({}) } as never);
		Object.defineProperty(model, 'findPaginated', { value: findPaginated });
		return { model, findPaginated };
	};
	const start = new Date('2026-12-01T00:00:00.000Z');
	const end = new Date('2026-12-07T23:59:59.999Z');

	it('selects the events of the given types within the period', () => {
		const { model, findPaginated } = setUp();
		const options = { sort: { ts: -1 as const }, skip: 0, limit: 25 };

		expect(model.findPaginatedXmppAuditEventsInPeriod({ types: ['xmpp.link.closed'], start, end }, options)).toBe('page');

		expect(findPaginated).toHaveBeenCalledWith({ t: { $in: ['xmpp.link.closed'] }, ts: { $gte: start, $lte: end } }, options);
	});

	it('narrows them to a peer domain, read literally, named as the domain or in the remote occupant address', () => {
		const { model, findPaginated } = setUp();

		model.findPaginatedXmppAuditEventsInPeriod({ types: ['xmpp.peer.rejected', 'xmpp.room.join.refused'], start, end, domain: 'allied.example' });

		expect(findPaginated).toHaveBeenCalledWith(
			{
				t: { $in: ['xmpp.peer.rejected', 'xmpp.room.join.refused'] },
				ts: { $gte: start, $lte: end },
				data: {
					$elemMatch: {
						$or: [
							{ key: 'domain', value: { $regex: 'allied\\.example', $options: 'i' } },
							{ key: 'occupant', value: { $regex: '@[^/]*allied\\.example[^/]*(/|$)', $options: 'i' } },
						],
					},
				},
			},
			undefined,
		);
	});
});
