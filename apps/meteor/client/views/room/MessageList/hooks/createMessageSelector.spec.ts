import type { IMessage } from '@rocket.chat/core-typings';

import { createFakeMessage } from '../../../../../tests/mocks/data';
import { createDocumentMapStore } from '../../../../lib/cachedStores/DocumentMapStore';
import { createMessageSelector } from './createMessageSelector';

describe('createMessageSelector', () => {
	it('reads the supplied snapshot even after a newer write', () => {
		const store = createDocumentMapStore<IMessage>();
		const first = createFakeMessage();
		const second = createFakeMessage();
		store.getState().store(first);
		const before = store.getState();
		store.getState().replaceAll([second]);
		const after = store.getState();
		const select = createMessageSelector(() => true);

		expect(select(before)).toEqual([first]);
		expect(select(after)).toEqual([second]);
		expect(select(before)).toEqual([first]);
	});

	it('filters and orders an unchanged snapshot only once', () => {
		const store = createDocumentMapStore<IMessage>();
		const earlier = createFakeMessage({ rid: 'room', ts: new Date(1) });
		const later = createFakeMessage({ rid: 'room', ts: new Date(2) });
		store.getState().storeMany([later, createFakeMessage({ rid: 'other' }), earlier]);
		const predicate = jest.fn((message: IMessage) => message.rid === 'room');
		const select = createMessageSelector(predicate);

		const result = select(store.getState());
		expect(result).toEqual([earlier, later]);
		expect(select(store.getState())).toBe(result);
		expect(predicate).toHaveBeenCalledTimes(3);
	});

	it('reflects inserts, edits, reactions, deletes and history replacement', () => {
		const store = createDocumentMapStore<IMessage>();
		const select = createMessageSelector(() => true);
		const read = () => select(store.getState());
		const original = createFakeMessage({ msg: 'original' });

		expect(read()).toEqual([]);
		store.getState().store(original);
		expect(read()).toEqual([original]);
		store.getState().update(
			() => true,
			(message) => ({ ...message, msg: 'edited' }),
		);
		expect(read()[0].msg).toBe('edited');
		const reacted = { ...read()[0], reactions: { ':wave:': { usernames: ['reader'] } } };
		store.getState().store(reacted);
		expect(read()[0]).toBe(reacted);
		store.getState().delete(original._id);
		expect(read()).toEqual([]);
		store.getState().replaceAll([original]);
		expect(read()).toEqual([original]);
	});

	it('keeps independent results for different filters on the same snapshot', () => {
		const store = createDocumentMapStore<IMessage>();
		const reply = createFakeMessage({ tmid: 'parent' });
		store.getState().store(reply);
		const all = createMessageSelector(() => true);
		const roots = createMessageSelector((message) => !message.tmid);

		expect(all(store.getState())).toEqual([reply]);
		expect(roots(store.getState())).toEqual([]);
		expect(all(store.getState())).toEqual([reply]);
	});
});
