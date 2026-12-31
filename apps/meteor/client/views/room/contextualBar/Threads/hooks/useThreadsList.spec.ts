import type { IMessage, IThreadMainMessage, Serialized } from '@rocket.chat/core-typings';
import type { StreamControllerRef } from '@rocket.chat/mock-providers';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useThreadsList } from './useThreadsList';

const RID = 'room-id';

const createThread = (_id: string, minute: number) => {
	const ts = new Date(Date.UTC(2026, 0, 1, 0, minute));

	return {
		_id,
		rid: RID,
		msg: _id,
		ts,
		tlm: ts,
		tcount: 1,
		replies: ['user-id'],
		_updatedAt: ts,
		u: { _id: 'user-id', username: 'user', name: 'User' },
	} as IThreadMainMessage;
};

const newer = createThread('newer', 2);
const older = createThread('older', 1);

const setup = async () => {
	const streamRef: StreamControllerRef<'room-messages'> = {};

	const wrapper = mockAppRoot()
		.withJohnDoe()
		.withStream('room-messages', streamRef)
		.withEndpoint('GET', '/v1/chat.getThreadsList', () => ({
			threads: JSON.parse(JSON.stringify([newer, older])) as Serialized<IThreadMainMessage>[],
			count: 2,
			offset: 0,
			total: 2,
		}))
		.build();

	const { result } = renderHook(() => useThreadsList({ rid: RID }), { wrapper });
	await waitFor(() => expect(result.current.data?.items).toHaveLength(2));

	const emit = (message: IMessage) => act(() => streamRef.controller?.emit(RID, [message]));
	const listed = () => ({ ids: result.current.data?.items.map(({ _id }) => _id), itemCount: result.current.data?.itemCount });

	return { emit, listed };
};

describe('useThreadsList', () => {
	it('should remove a message from the list once its last reply is deleted', async () => {
		const { emit, listed } = await setup();
		const { tcount: _tcount, tlm: _tlm, replies: _replies, ...message } = newer;

		emit(message);

		await waitFor(() => expect(listed()).toEqual({ ids: ['older'], itemCount: 1 }));
	});

	it('should keep the list as it is when a message that is not a thread arrives', async () => {
		const { emit, listed } = await setup();
		const { tcount: _tcount, tlm: _tlm, replies: _replies, ...message } = createThread('regular', 3);

		emit(message);

		expect(listed()).toEqual({ ids: ['newer', 'older'], itemCount: 2 });
	});
});
