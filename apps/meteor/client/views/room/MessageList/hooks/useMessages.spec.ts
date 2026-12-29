import { useSetting, useUserPreference } from '@rocket.chat/ui-contexts';
import { renderHook } from '@testing-library/react';

import { createFakeMessage } from '../../../../../tests/mocks/data';
import { Messages } from '../../../../stores';
import { useMessages } from './useMessages';

jest.mock('../../../../stores', () => jest.requireActual('../../../../stores/Messages'));
jest.mock('../../contexts/RoomContext', () => ({ useRoom: () => ({}) }));
jest.mock('@rocket.chat/ui-contexts', () => ({ useSetting: jest.fn(), useUserPreference: jest.fn() }));

afterEach(() => {
	Messages.state.replaceAll([]);
});

it('reselects the same records when thread visibility, system messages or the room changes', () => {
	jest.mocked(useSetting).mockReturnValue([]);
	jest.mocked(useUserPreference).mockReturnValue(false);
	const root = createFakeMessage({ rid: 'a', ts: new Date(1) });
	const reply = createFakeMessage({ rid: 'a', tmid: root._id, ts: new Date(2) });
	const joined = createFakeMessage({ rid: 'a', t: 'uj', ts: new Date(3) });
	const other = createFakeMessage({ rid: 'b' });
	Messages.state.storeMany([other, joined, reply, root]);
	const { result, rerender, unmount } = renderHook(useMessages, { initialProps: { rid: 'a' } });

	expect(result.current).toEqual([root, joined]);
	jest.mocked(useUserPreference).mockReturnValue(true);
	rerender({ rid: 'a' });
	expect(result.current).toEqual([root, reply, joined]);
	jest.mocked(useSetting).mockReturnValue(['uj']);
	rerender({ rid: 'a' });
	expect(result.current).toEqual([root, reply]);
	rerender({ rid: 'b' });
	expect(result.current).toEqual([other]);
	unmount();
});

it('does not rescan an unchanged message snapshot on a parent rerender', () => {
	jest.mocked(useSetting).mockReturnValue([]);
	jest.mocked(useUserPreference).mockReturnValue(false);
	Messages.state.store(createFakeMessage({ rid: 'a' }));

	const values = jest.spyOn(Messages.state.records, 'values');
	try {
		const { result, rerender, unmount } = renderHook(useMessages, { initialProps: { rid: 'a' } });
		const initial = result.current;
		expect(initial).toHaveLength(1);
		expect(values).toHaveBeenCalled();
		values.mockClear();
		rerender({ rid: 'a' });
		expect(result.current).toBe(initial);
		expect(values).not.toHaveBeenCalled();
		unmount();
	} finally {
		values.mockRestore();
	}
});
