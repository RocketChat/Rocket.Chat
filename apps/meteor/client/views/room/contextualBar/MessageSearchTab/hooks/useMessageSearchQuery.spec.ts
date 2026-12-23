import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { createFakeMessage, createFakeRoom } from '../../../../../../tests/mocks/data';
import { useMessageSearchQuery } from './useMessageSearchQuery';

jest.mock('../../../contexts/RoomContext', () => ({
	useRoom: () => room,
}));

const room = createFakeRoom();
const hits = Array.from({ length: 25 }, () => JSON.parse(JSON.stringify(createFakeMessage({ rid: room._id }))));
const searchPage = ({ offset = 0, count = 0 }) => ({ messages: hits.slice(Number(offset), Number(offset) + Number(count)) });
const searchMessages = jest.fn(searchPage);

const renderSearch = () =>
	renderHook(() => useMessageSearchQuery({ searchText: 'hello', pageSize: 10, globalSearch: false }), {
		wrapper: mockAppRoot().withEndpoint('GET', '/v1/chat.search', searchMessages).build(),
	});

beforeEach(() => searchMessages.mockClear());

it('should fetch each page once, starting where the previous one ended', async () => {
	const { result } = renderSearch();
	await waitFor(() => expect(result.current.data).toHaveLength(10));

	await act(() => result.current.fetchNextPage());
	await act(() => result.current.fetchNextPage());

	expect(searchMessages.mock.calls.map(([{ offset, count }]) => [offset, count])).toEqual([
		[0, 10],
		[10, 10],
		[20, 10],
	]);
	await waitFor(() => expect(result.current.data?.map(({ _id }) => _id)).toEqual(hits.map(({ _id }) => _id)));
});

it('should have no next page once a page comes back short', async () => {
	const { result } = renderSearch();
	await waitFor(() => expect(result.current.hasNextPage).toBe(true));

	await act(() => result.current.fetchNextPage());
	await act(() => result.current.fetchNextPage());

	await waitFor(() => expect(result.current.hasNextPage).toBe(false));
});

it('should list a message once when a newer message shifts it into the next page', async () => {
	const { result } = renderSearch();
	await waitFor(() => expect(result.current.data).toHaveLength(10));
	searchMessages.mockImplementationOnce(({ offset = 0, count = 0 }) => ({
		messages: hits.slice(Number(offset) - 1, Number(offset) + Number(count) - 1),
	}));

	await act(() => result.current.fetchNextPage());

	await waitFor(() => expect(result.current.data?.map(({ _id }) => _id)).toEqual(hits.slice(0, 19).map(({ _id }) => _id)));
});
