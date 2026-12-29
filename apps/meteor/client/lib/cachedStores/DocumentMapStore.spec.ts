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

interface ITestRecord {
	_id: string;
	name: string;
}

describe('DocumentMapStore', () => {
	describe('non-string _id normalization', () => {
		it('replaces the previous entry when the same BSON ObjectId-like _id is stored twice', () => {
			const useStore = createDocumentMapStore<ITestRecord>();

			// A Mongo ObjectId instance: not a string, but exposes toHexString().
			const objectIdLike = { toHexString: () => '507f1f77bcf86cd799439011' };

			useStore.getState().store({ _id: objectIdLike as unknown as string, name: 'first' });
			// A distinct object instance representing the *same* id, as would arrive on a second DDP merge.
			const secondInstance = { toHexString: () => '507f1f77bcf86cd799439011' };
			useStore.getState().store({ _id: secondInstance as unknown as string, name: 'second' });

			expect(useStore.getState().records.size).toBe(1);
			expect(Array.from(useStore.getState().records.values())[0].name).toBe('second');
		});

		it('replaces the previous entry when the same EJSON binary _id is stored twice', () => {
			const useStore = createDocumentMapStore<ITestRecord>();

			const binaryId = { buffer: { $binary: 'an/HuDdrg3tLiqbD' } };

			useStore.getState().store({ _id: binaryId as unknown as string, name: 'first' });
			useStore.getState().store({ _id: { buffer: { $binary: 'an/HuDdrg3tLiqbD' } } as unknown as string, name: 'second' });

			expect(useStore.getState().records.size).toBe(1);
		});

		it('deletes a record stored with a non-string _id when given an equivalent but distinct instance', () => {
			const useStore = createDocumentMapStore<ITestRecord>();

			useStore.getState().store({ _id: { toHexString: () => 'abc123' } as unknown as string, name: 'first' });
			useStore.getState().delete({ toHexString: () => 'abc123' } as unknown as string);

			expect(useStore.getState().records.size).toBe(0);
		});

		it('does not collapse different ids into the same entry', () => {
			const useStore = createDocumentMapStore<ITestRecord>();

			useStore.getState().store({ _id: { toHexString: () => 'aaa' } as unknown as string, name: 'first' });
			useStore.getState().store({ _id: { toHexString: () => 'bbb' } as unknown as string, name: 'second' });

			expect(useStore.getState().records.size).toBe(2);
		});

		it('still works for plain string ids (no regression)', () => {
			const useStore = createDocumentMapStore<ITestRecord>();

			useStore.getState().store({ _id: 'room-1', name: 'first' });
			useStore.getState().store({ _id: 'room-1', name: 'updated' });

			expect(useStore.getState().records.size).toBe(1);
			expect(useStore.getState().get('room-1')?.name).toBe('updated');
		});
	});
});

it('retries a stale async update using the normalized id', async () => {
	const id = () => ({ toHexString: () => 'abc123' }) as unknown as string;
	const store = createDocumentMapStore<Doc>();
	store.getState().store({ _id: id(), text: 'one', pending: true });
	const updating = store.getState().updateAsync(isPending, async (record) => {
		await Promise.resolve();
		return { ...record, text: 'read ' + record.text, pending: false };
	});
	store.getState().store({ _id: id(), text: 'two', pending: true });
	await updating;
	expect(store.getState().records.size).toBe(1);
	expect(store.getState().get(id())?.text).toBe('read two');
});
