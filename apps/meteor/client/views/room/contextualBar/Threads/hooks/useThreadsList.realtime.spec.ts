import type { IThreadMainMessage, Serialized } from '@rocket.chat/core-typings';
import type { StreamControllerRef } from '@rocket.chat/mock-providers';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { createFakeMessage } from '../../../../../../tests/mocks/data';
import { useThreadsList } from './useThreadsList';

const setup = async () => {
	const rid = 'room';
	const stream: StreamControllerRef<'room-messages'> = {};
	const older = createFakeMessage<IThreadMainMessage>({ _id: 'older', rid, tcount: 1, tlm: new Date(1000), replies: [] });
	const newer = { ...older, _id: 'newer', tlm: new Date(2000) };
	const threads = JSON.parse(JSON.stringify([newer, older])) as Serialized<IThreadMainMessage>[];
	const wrapper = mockAppRoot()
		.withJohnDoe()
		.withStream('room-messages', stream)
		.withEndpoint('GET', '/v1/chat.getThreadsList', () => ({ threads, count: 2, offset: 0, total: 2 }))
		.build();

	const { result } = renderHook(() => useThreadsList({ rid }), { wrapper });
	const ids = () => result.current.data?.items.map(({ _id }) => _id);
	await waitFor(() => expect(ids()).toEqual(['newer', 'older']));

	const updateOlder = (tlm: Date) =>
		act(() => {
			stream.controller?.emit(rid, [{ ...older, tcount: 2, tlm }]);
		});

	return { result, ids, updateOlder, older };
};

it('moves an existing thread to the top when it receives the latest reply', async () => {
	const { result, ids, updateOlder } = await setup();
	updateOlder(new Date(3000));

	await waitFor(() => expect(ids()).toEqual(['older', 'newer']));
	expect(result.current.data?.items[0].tcount).toBe(2);
	expect(result.current.data?.itemCount).toBe(2);
});

it('updates the reply count without reordering threads when the last reply time is unchanged', async () => {
	const { result, ids, updateOlder, older } = await setup();
	updateOlder(older.tlm);

	await waitFor(() => expect(result.current.data?.items[1].tcount).toBe(2));
	expect(ids()).toEqual(['newer', 'older']);
	expect(result.current.data?.itemCount).toBe(2);
});
