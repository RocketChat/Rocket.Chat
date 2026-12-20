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
import { MessagesRaw } from './Messages';

const at = new Date(1000);

const createModel = () => {
	const model = new MessagesRaw({ collection: () => ({}) } as never);
	const find = jest.fn();
	const trashFind = jest.fn();
	Object.defineProperty(model, 'find', { value: find });
	Object.defineProperty(model, 'trashFind', { value: trashFind });
	return { model, find, trashFind };
};

describe('MessagesRaw.findForUpdatesFromCursor', () => {
	it('selects the visible messages updated after a time-only cursor', () => {
		const { model, find } = createModel();

		model.findForUpdatesFromCursor('room', { at }, { limit: 11 });

		expect(find).toHaveBeenCalledWith({ rid: 'room', _hidden: { $ne: true }, _updatedAt: { $gt: at } }, { limit: 11 });
	});

	it('breaks a tie in the cursor millisecond by _id, in both directions', () => {
		const { model, find } = createModel();

		model.findForUpdatesFromCursor('room', { at, id: 'm1' });
		model.findForUpdatesFromCursor('room', { at, id: 'm1', before: true });

		expect(find.mock.calls.map(([filter]) => filter)).toEqual([
			{ rid: 'room', _hidden: { $ne: true }, $or: [{ _updatedAt: { $gt: at } }, { _updatedAt: at, _id: { $gt: 'm1' } }] },
			{ rid: 'room', _hidden: { $ne: true }, $or: [{ _updatedAt: { $lt: at } }, { _updatedAt: at, _id: { $lt: 'm1' } }] },
		]);
	});
});

describe('MessagesRaw.trashFindDeletedFromCursor', () => {
	it('filters on the deletion time, the field that the deleted pages are sorted by', () => {
		const { model, trashFind } = createModel();

		model.trashFindDeletedFromCursor('room', { at, before: true });
		model.trashFindDeletedFromCursor('room', { at, id: 'm1' });

		expect(trashFind.mock.calls.map(([filter]) => filter)).toEqual([
			{ rid: 'room', _deletedAt: { $lt: at } },
			{ rid: 'room', $or: [{ _deletedAt: { $gt: at } }, { _deletedAt: at, _id: { $gt: 'm1' } }] },
		]);
	});
});
