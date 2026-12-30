import { useSetting, useUserPreference } from '@rocket.chat/ui-contexts';
import { renderHook } from '@testing-library/react';

import { createFakeMessage, createFakeRoom } from '../../../../../tests/mocks/data';
import { Messages } from '../../../../stores';
import { useRoom } from '../../contexts/RoomContext';
import { useMessages } from './useMessages';

jest.mock('../../../../stores', () => jest.requireActual('../../../../stores/Messages'));
jest.mock('../../contexts/RoomContext', () => ({ useRoom: jest.fn() }));
jest.mock('@rocket.chat/ui-contexts', () => ({ useSetting: jest.fn(), useUserPreference: jest.fn() }));

beforeEach(() => {
	jest.mocked(useRoom).mockReturnValue(createFakeRoom({ _id: 'a', sysMes: [] }));
	jest.mocked(useSetting).mockReturnValue([]);
	jest.mocked(useUserPreference).mockReturnValue(false);
});

afterEach(() => {
	Messages.state.replaceAll([]);
});

it('reselects the same records when thread visibility, system messages or the room changes', () => {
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
	jest.mocked(useRoom).mockReturnValue(createFakeRoom({ _id: 'b' }));
	rerender({ rid: 'b' });
	expect(result.current).toEqual([other]);
	unmount();
});

it('hides and restores system messages when only the room settings change', () => {
	const room = createFakeRoom({ _id: 'a', sysMes: [] });
	jest.mocked(useRoom).mockReturnValue(room);
	const message = createFakeMessage({ rid: room._id, ts: new Date(1) });
	const joined = createFakeMessage({ rid: room._id, t: 'uj', ts: new Date(2) });
	Messages.state.storeMany([message, joined]);
	const { result, rerender, unmount } = renderHook(useMessages, { initialProps: { rid: room._id } });

	expect(result.current).toEqual([message, joined]);
	jest.mocked(useRoom).mockReturnValue({ ...room, sysMes: ['uj'] });
	rerender({ rid: room._id });
	expect(result.current).toEqual([message]);
	jest.mocked(useRoom).mockReturnValue(room);
	rerender({ rid: room._id });
	expect(result.current).toEqual([message, joined]);
	unmount();
});

it('does not rescan an unchanged message snapshot on a parent rerender', () => {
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
