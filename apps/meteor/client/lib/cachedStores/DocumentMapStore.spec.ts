import { createDocumentMapStore } from './DocumentMapStore';

type Doc = { _id: string; text: string; pending?: boolean };

const isPending = (doc: Doc) => Boolean(doc.pending);
const pendingDoc = (text: string): Doc => ({ _id: 'a', text, pending: true });

describe('updateAsync', () => {
	const updateWhile = async (change: (store: ReturnType<typeof createDocumentMapStore<Doc>>) => void) => {
		const onInvalidate = jest.fn();
		const store = createDocumentMapStore<Doc>({ onInvalidate });
		store.getState().store(pendingDoc('one'));
		onInvalidate.mockClear();

		const updating = store.getState().updateAsync(isPending, async ({ _id, text }) => {
			await new Promise((resolve) => setTimeout(resolve, 0));
			return { _id, text: `read ${text}` };
		});
		change(store);
		onInvalidate.mockClear();
		await updating;

		return { records: [...store.getState().records.values()], onInvalidate };
	};

	it('stores the result and announces it', async () => {
		const { records, onInvalidate } = await updateWhile(() => undefined);

		expect(records).toEqual([{ _id: 'a', text: 'read one' }]);
		expect(onInvalidate).toHaveBeenCalledWith({ _id: 'a', text: 'read one' });
	});

	it('keeps a record that arrived meanwhile', async () => {
		const { records } = await updateWhile((store) => store.getState().store({ _id: 'b', text: 'new' }));

		expect(records).toEqual([
			{ _id: 'a', text: 'read one' },
			{ _id: 'b', text: 'new' },
		]);
	});

	it('does not bring back a record that was deleted meanwhile', async () => {
		const { records } = await updateWhile((store) => store.getState().delete('a'));

		expect(records).toEqual([]);
	});

	it('keeps a change of the same record', async () => {
		const { records } = await updateWhile((store) => store.getState().store({ _id: 'a', text: 'edited' }));

		expect(records).toEqual([{ _id: 'a', text: 'edited' }]);
	});

	it('updates again a record that changed and still matches', async () => {
		const { records } = await updateWhile((store) => store.getState().store(pendingDoc('two')));

		expect(records).toEqual([{ _id: 'a', text: 'read two' }]);
	});
});
