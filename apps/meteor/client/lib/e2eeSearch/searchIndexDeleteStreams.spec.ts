import { createFakeSearchIndexBackend } from '../../../tests/mocks/client/fakeSearchIndexBackend';
import { createSearchIndexDeleteStreams } from './searchIndexDeleteStreams';
import type { SearchIndexDeleteHandlers } from './searchIndexDeleteStreams';
import { createSearchIndexWriter } from './searchIndexWriter';

const setup = (maxRooms?: number) => {
	const handlers = new Map<string, SearchIndexDeleteHandlers>();
	const stops = new Map<string, jest.Mock>();
	const onDelete = jest.fn();
	const onDeleteBulk = jest.fn();
	const streams = createSearchIndexDeleteStreams({
		onDelete,
		onDeleteBulk,
		maxRooms,
		subscribe: (rid, roomHandlers) => {
			handlers.set(rid, roomHandlers);
			const stop = jest.fn();
			stops.set(rid, stop);
			return stop;
		},
	});
	return { streams, handlers, stops, onDelete, onDeleteBulk };
};

describe('createSearchIndexDeleteStreams', () => {
	it('tells whether it followed every room since the last catch-up started, false once a room was past the most rooms', () => {
		const { streams } = setup(2);
		expect(streams.followsAll()).toBe(true);

		streams.sync(new Set(['r1', 'r2', 'r3']));
		expect(streams.followsAll()).toBe(false);

		// The catch-up does not cover the deletes that r3 misses while the catch-up runs.
		streams.noteCatchUpStart();
		streams.sync(new Set(['r1', 'r2']));
		expect(streams.followsAll()).toBe(false);

		streams.noteCatchUpStart();
		expect(streams.followsAll()).toBe(true);
	});

	it('follows only the first rooms up to the most rooms, and keeps them while they stay in the set', () => {
		const { streams, handlers, stops } = setup(2);

		streams.sync(new Set(['r1', 'r2', 'r3']));
		expect([...handlers.keys()]).toEqual(['r1', 'r2']);

		// A new message moves r3 first: the followed rooms keep their streams.
		streams.sync(new Set(['r3', 'r1', 'r2']));
		expect([...handlers.keys()]).toEqual(['r1', 'r2']);
		expect(stops.get('r1')).not.toHaveBeenCalled();
		expect(stops.get('r2')).not.toHaveBeenCalled();

		// The user left r2: its place goes to r3.
		streams.sync(new Set(['r3', 'r1']));
		expect(stops.get('r2')).toHaveBeenCalledTimes(1);
		expect([...handlers.keys()]).toEqual(['r1', 'r2', 'r3']);
	});

	it('starts the streams of each room once, and stops the streams of a room that left the set', () => {
		const { streams, handlers, stops } = setup();

		streams.sync(new Set(['r1', 'r2']));
		streams.sync(new Set(['r1', 'r2']));
		expect([...handlers.keys()]).toEqual(['r1', 'r2']);

		streams.sync(new Set(['r2', 'r3']));
		expect(stops.get('r1')).toHaveBeenCalledTimes(1);
		expect(stops.get('r2')).not.toHaveBeenCalled();
		expect([...handlers.keys()]).toEqual(['r1', 'r2', 'r3']);

		streams.sync(new Set());
		expect(stops.get('r2')).toHaveBeenCalledTimes(1);
		expect(stops.get('r3')).toHaveBeenCalledTimes(1);
	});

	it('starts a room again after it left the set and came back', () => {
		const { streams, stops } = setup();
		const firstStop = () => stops.get('r1');

		streams.sync(new Set(['r1']));
		const first = firstStop();
		streams.sync(new Set());
		streams.sync(new Set(['r1']));

		expect(first).toHaveBeenCalledTimes(1);
		expect(stops.get('r1')).not.toBe(first);
	});

	it('passes the delete events of a room to the handlers', () => {
		const { streams, handlers, onDelete, onDeleteBulk } = setup();
		streams.sync(new Set(['r1']));

		handlers.get('r1')?.onDelete({ _id: 'm1', rid: 'r1' });
		handlers.get('r1')?.onDeleteBulk({ rid: 'r1', ids: ['m2', 'm3'] });

		expect(onDelete).toHaveBeenCalledWith({ _id: 'm1', rid: 'r1' });
		expect(onDeleteBulk).toHaveBeenCalledWith({ rid: 'r1', ids: ['m2', 'm3'] });
	});

	it('removes from the index a message deleted in an indexed room that is not open', async () => {
		const backend = createFakeSearchIndexBackend();
		await backend.open({ userId: 'u1' });
		await backend.upsert([{ id: 'm1', rid: 'r1', uid: 'u1', username: 'alice', ts: 1, updatedAt: 1, kind: 'text', body: 'falcon' }]);
		const writer = createSearchIndexWriter({ getBackend: () => backend });
		let roomHandlers: SearchIndexDeleteHandlers | undefined;
		const streams = createSearchIndexDeleteStreams({
			onDelete: ({ _id }) => void writer.remove([_id]),
			onDeleteBulk: () => undefined,
			subscribe: (_rid, handlers) => {
				roomHandlers = handlers;
				return () => undefined;
			},
		});

		streams.sync(new Set(['r1']));
		roomHandlers?.onDelete({ _id: 'm1', rid: 'r1' });
		await writer.flush();

		await expect(backend.search({ text: 'falcon', rid: 'r1' })).resolves.toEqual([]);
	});
});
