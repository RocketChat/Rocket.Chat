import { mockAppRoot } from '@rocket.chat/mock-providers';
import { LayoutContext } from '@rocket.chat/ui-contexts';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, useContext, type ReactNode } from 'react';

import { createFakeRoom, createFakeSubscription } from '../../../../tests/mocks/data';
import { NotSubscribedToRoomError } from '../../../lib/errors/NotSubscribedToRoomError';
import { RoomNotFoundError } from '../../../lib/errors/RoomNotFoundError';
import { LegacyRoomManager } from '../../../lib/LegacyRoomManager';
import { Rooms, Subscriptions } from '../../../stores';
import { useOpenRoom } from './useOpenRoom';

jest.mock('../../../lib/LegacyRoomManager', () => ({
	LegacyRoomManager: { open: jest.fn(), close: jest.fn() },
}));

jest.mock('../../../lib/RoomManager', () => ({
	RoomManager: { opened: null },
}));

jest.mock('./useOpenRoomMutation', () => ({
	useOpenRoomMutation: () => ({ mutateAsync: jest.fn() }),
}));

const EmbeddedLayout = ({ children }: { children: ReactNode }) =>
	createElement(LayoutContext.Provider, { value: { ...useContext(LayoutContext), isEmbedded: true } }, children);

afterEach(() => {
	Subscriptions.state.replaceAll([]);
	Rooms.state.replaceAll([]);
});

describe('useOpenRoom', () => {
	describe('type-aware subscription cache lookup', () => {
		it('resolves /channel/<name> to the channel even when a DM with the same name is cached', async () => {
			const channelRid = 'channel-rid-abc';
			const dmRid = 'dm-rid-abc';
			const sharedName = 'alex';

			// Seed cache: only a DM subscription named 'alex' — no channel subscription
			Subscriptions.state.store(createFakeSubscription({ t: 'd', name: sharedName, rid: dmRid, open: true }));
			Rooms.state.store(createFakeRoom({ _id: dmRid, t: 'd' }));

			const channelRoom = createFakeRoom({ _id: channelRid, t: 'c', name: sharedName });

			const { result } = renderHook(() => useOpenRoom({ type: 'c', reference: sharedName }), {
				wrapper: mockAppRoot()
					.withJohnDoe()
					.withPermission('preview-c-room')
					.withEndpoint('GET', '/v1/rooms.getByTypeAndName', () => ({ room: channelRoom }) as any)
					.build(),
			});

			await waitFor(() => expect(result.current.isSuccess).toBe(true));
			expect(result.current.data?.rid).toBe(channelRid);
		});

		it('resolves from cache when a channel subscription with a matching name and type is already cached', async () => {
			const channelRid = 'channel-rid-general';
			const channelName = 'general';

			Subscriptions.state.store(createFakeSubscription({ t: 'c', name: channelName, rid: channelRid, open: true }));
			Rooms.state.store(createFakeRoom({ _id: channelRid, t: 'c', name: channelName }));

			const { result } = renderHook(() => useOpenRoom({ type: 'c', reference: channelName }), {
				wrapper: mockAppRoot().withJohnDoe().build(),
			});

			await waitFor(() => expect(result.current.isSuccess).toBe(true));
			expect(result.current.data?.rid).toBe(channelRid);
		});

		it('resolves a DM from cache when navigating by rid', async () => {
			const dmRid = 'dm-rid-xyz';

			Subscriptions.state.store(createFakeSubscription({ t: 'd', name: 'bob', rid: dmRid, open: true }));
			Rooms.state.store(createFakeRoom({ _id: dmRid, t: 'd' }));

			const { result } = renderHook(() => useOpenRoom({ type: 'd', reference: dmRid }), {
				wrapper: mockAppRoot().withJohnDoe().build(),
			});

			await waitFor(() => expect(result.current.isSuccess).toBe(true));
			expect(result.current.data?.rid).toBe(dmRid);
		});
	});

	it.each([true, false])('stores a missing DM subscription before starting the message stream (embedded: %s)', async (embedded) => {
		const dmRid = 'dm-rid-cold';
		const subscribedWhenOpened = jest.fn();
		(LegacyRoomManager.open as jest.Mock).mockImplementationOnce(({ rid }) =>
			subscribedWhenOpened(!!Subscriptions.state.find((record) => record.rid === rid)),
		);

		const { result } = renderHook(() => useOpenRoom({ type: 'd', reference: dmRid }), {
			wrapper: mockAppRoot()
				.withJohnDoe()
				.withEndpoint('GET', '/v1/rooms.getByTypeAndName', () => ({ room: createFakeRoom({ _id: dmRid, t: 'd' }) }) as any)
				.withEndpoint(
					'GET',
					'/v1/subscriptions.getOne',
					() => ({ subscription: { _id: 'sub-id', rid: dmRid, t: 'd', name: 'bob', u: { _id: 'john.doe' }, open: true } }) as any,
				)
				.wrap((children) => (embedded ? createElement(EmbeddedLayout, null, children) : children))
				.build(),
		});

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(subscribedWhenOpened).toHaveBeenCalledWith(true);
	});

	it('does not open a direct message with no subscription', async () => {
		const reference = 'missing-sub';
		const { result } = renderHook(() => useOpenRoom({ type: 'd', reference }), {
			wrapper: mockAppRoot()
				.withJohnDoe()
				.withEndpoint('GET', '/v1/rooms.getByTypeAndName', () => ({ room: createFakeRoom({ _id: reference, t: 'd' }) }) as any)
				.withEndpoint('GET', '/v1/subscriptions.getOne', async () => ({ subscription: null, success: true }))
				.build(),
		});

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toBeInstanceOf(NotSubscribedToRoomError);
		expect(LegacyRoomManager.open).not.toHaveBeenCalledWith({ typeName: `d${reference}`, rid: reference });
	});

	describe('error classification', () => {
		it('maps error-no-permission to RoomNotFoundError without retrying (regression for #40991)', async () => {
			const getRoomByTypeAndName = jest.fn().mockImplementation(() => {
				throw Object.assign(new Error('No permission'), { errorType: 'error-no-permission' });
			});

			const { result } = renderHook(() => useOpenRoom({ type: 'p', reference: 'private-channel' }), {
				wrapper: mockAppRoot().withJohnDoe().withEndpoint('GET', '/v1/rooms.getByTypeAndName', getRoomByTypeAndName).build(),
			});

			await waitFor(() => expect(result.current.isError).toBe(true));
			expect(result.current.error).toBeInstanceOf(RoomNotFoundError);
			expect(getRoomByTypeAndName).toHaveBeenCalledTimes(1);
		});

		it('maps error-invalid-room to RoomNotFoundError without retrying for non-DM rooms', async () => {
			const getRoomByTypeAndName = jest.fn().mockImplementation(() => {
				throw Object.assign(new Error('Invalid room'), { errorType: 'error-invalid-room' });
			});

			const { result } = renderHook(() => useOpenRoom({ type: 'c', reference: 'missing-channel' }), {
				wrapper: mockAppRoot().withJohnDoe().withEndpoint('GET', '/v1/rooms.getByTypeAndName', getRoomByTypeAndName).build(),
			});

			await waitFor(() => expect(result.current.isError).toBe(true));
			expect(result.current.error).toBeInstanceOf(RoomNotFoundError);
			expect(getRoomByTypeAndName).toHaveBeenCalledTimes(1);
		});

		it('retries unclassified transient errors and recovers on a later attempt', async () => {
			const channelRid = 'channel-rid-transient';
			const channelName = 'flaky-channel';
			const channelRoom = createFakeRoom({ _id: channelRid, t: 'c', name: channelName });

			const getRoomByTypeAndName = jest
				.fn()
				.mockImplementationOnce(() => {
					throw new Error('network down');
				})
				.mockImplementation(() => ({ room: channelRoom }));

			const { result } = renderHook(() => useOpenRoom({ type: 'c', reference: channelName }), {
				wrapper: mockAppRoot()
					.withJohnDoe()
					.withPermission('preview-c-room')
					.withEndpoint('GET', '/v1/rooms.getByTypeAndName', getRoomByTypeAndName)
					.build(),
			});

			// Backoff is Math.min(1000 * 2 ** attempt, 5000); first retry fires after ~1s.
			await waitFor(() => expect(result.current.isSuccess).toBe(true), { timeout: 3000 });
			expect(result.current.data?.rid).toBe(channelRid);
			expect(getRoomByTypeAndName).toHaveBeenCalledTimes(2);
		});
	});
});
