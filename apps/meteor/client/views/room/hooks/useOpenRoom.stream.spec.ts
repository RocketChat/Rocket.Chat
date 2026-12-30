import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { renderHook, waitFor } from '@testing-library/react';

import { createFakeMessage, createFakeRoom, createFakeSubscription } from '../../../../tests/mocks/data';
import { clearMatrixOutbox, enqueueMatrixText, hasMatrixPending } from '../../../lib/chats/matrixOutbox';
import { LegacyRoomManager } from '../../../lib/LegacyRoomManager';
import '../../../lib/rooms/roomTypes/private';
import '../../../lib/rooms/roomTypes/public';
import { Messages, Rooms, Subscriptions } from '../../../stores';
import { useRedirectOnSettingsChanged } from '../providers/hooks/useRedirectOnSettingsChanged';
import { useOpenRoom } from './useOpenRoom';

const mockStream = jest.fn();
jest.mock('../../../cachedStores', () => ({ SubscriptionsCachedStore: { upsertSubscription: jest.fn() } }));
jest.mock('../../../lib/SDKClient', () => ({ sdk: { stream: (...args: unknown[]) => mockStream(...args), stop: jest.fn() } }));
jest.mock('../../../lib/onClientMessageReceived', () => ({ onClientMessageReceived: (message: IMessage) => message }));
jest.mock('../../../lib/getRoomAvatarURL', () => ({ getRoomAvatarURL: jest.fn() }));
jest.mock('../../../lib/getUserPreference', () => ({ getUserPreference: jest.fn() }));
jest.mock('../../../lib/user', () => ({ getUserId: () => 'john.doe' }));
jest.mock('../../../lib/toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../../lib/utils/fireGlobalEvent', () => ({ fireGlobalEvent: jest.fn() }));
jest.mock('../../../lib/authorization', () => ({ hasPermission: jest.fn() }));
jest.mock('../../../lib/appLayout', () => ({ appLayout: { wrap: jest.fn() } }));
jest.mock('../../../providers/RouterProvider', () => ({ router: { defineRoutes: jest.fn() } }));
jest.mock('../../root/MainLayout', () => () => null);
jest.mock('../RoomRoute', () => () => null);
jest.mock('./useOpenRoomMutation', () => ({ useOpenRoomMutation: () => ({ mutateAsync: jest.fn() }) }));

type Receive = (message: IMessage) => Promise<void>;
const listeners = new Set<Receive>();
const acknowledge: (() => void)[] = [];
let alreadyReady: boolean;

beforeEach(() => {
	alreadyReady = true;
	mockStream.mockImplementation((name: string, _key: string[], receive: Receive) => {
		if (name === 'room-messages') listeners.add(receive);
		return {
			onChange: (callback: (event: { msg: string }) => void) => {
				const ready = () => callback({ msg: 'ready' });
				if (alreadyReady) ready();
				else acknowledge.push(ready);
			},
			stop: () => listeners.delete(receive),
		};
	});
});

afterEach(() => {
	LegacyRoomManager.closeAllRooms();
	clearMatrixOutbox();
	acknowledge.length = 0;
	listeners.clear();
	Messages.state.replaceAll([]);
	Subscriptions.state.replaceAll([]);
	Rooms.state.replaceAll([]);
});

describe.each([
	{ type: 'c', route: 'channel' },
	{ type: 'p', route: 'group' },
] as const)('$route thread links', ({ type, route }) => {
	const rid = 'thread-room-id';
	const name = 'internal-matrix-name';
	const fname = 'Project';

	it.each(['cache', 'server'])('keeps one live stream across the ID-to-name redirect (%s)', async (source) => {
		const room = createFakeRoom({ _id: rid, t: type, name, fname });
		const routeName = source === 'cache' ? 'cached-alias' : name;
		const subscription = createFakeSubscription({ rid, t: type, name: routeName, fname, open: true });
		const getRoom = jest.fn().mockReturnValue({ room });
		const navigate = jest.fn();
		alreadyReady = source === 'cache';
		if (source === 'cache') {
			Rooms.state.store(room);
			Subscriptions.state.store(subscription);
		}

		const wrapper = mockAppRoot()
			.withJohnDoe()
			.withPermission('preview-c-room')
			.withEndpoint('GET', '/v1/rooms.getByTypeAndName', getRoom)
			.withRouter({
				getRouteName: () => route,
				getRouteParameters: () => ({ name: rid, tab: 'thread', context: 'parent' }),
				getSearchParameters: () => ({ msg: 'reply' }),
				navigate,
			})
			.build();
		const { result, rerender } = renderHook((reference: string) => useOpenRoom({ type, reference }), { wrapper, initialProps: rid });
		await waitFor(() => expect(result.current).toMatchObject({ isSuccess: true, isPlaceholderData: false, data: { rid } }));
		const stream = LegacyRoomManager.listenRoomPropsByRid(rid, 'streamActive');
		const record = LegacyRoomManager.getOpenedRoomByRid(rid);
		expect(record?.typeName).toBe(type + name);
		expect(listeners.size).toBe(1);
		if (source === 'server') {
			Subscriptions.state.store(subscription);
		}
		expect(Boolean(stream.getSnapshotValue())).toBe(alreadyReady);

		renderHook(() => useRedirectOnSettingsChanged(subscription), { wrapper });
		expect(navigate).toHaveBeenCalledWith({
			pattern: `/${route}/:name/:tab?/:context?`,
			params: { name: routeName, tab: 'thread', context: 'parent' },
			search: { msg: 'reply' },
		});
		rerender(routeName);
		await waitFor(() => expect(result.current).toMatchObject({ isSuccess: true, isPlaceholderData: false, data: { rid } }));
		expect(getRoom).toHaveBeenCalledTimes(source === 'cache' ? 0 : 1);
		expect(Object.values(LegacyRoomManager.openedRooms)).toEqual([record]);
		expect(LegacyRoomManager.getOpenedRoomByRid(rid)).toBe(record);
		if (source === 'server') {
			acknowledge[0]();
		}
		expect(Boolean(stream.getSnapshotValue())).toBe(alreadyReady);
		if (source === 'server') {
			acknowledge[1]();
		}
		expect(stream.getSnapshotValue()).toBe(true);
		expect(listeners.size).toBe(1);
		const message = createFakeMessage({ rid, _id: 'live', ts: new Date() });
		await Promise.all(Array.from(listeners, (receive) => receive(message)));
		expect(Messages.state.get(message._id)?.rid).toBe(rid);
	});

	it('leaves other rooms named after the route or the ID alias open', () => {
		for (const otherName of [route, rid]) {
			const other = createFakeRoom({ _id: `other-${otherName}`, t: type, name: otherName });
			Rooms.state.store(other);
			LegacyRoomManager.open({ typeName: type + otherName, rid: other._id });
		}
		const subscription = createFakeSubscription({ rid, t: type, name, fname, open: true });
		renderHook(() => useRedirectOnSettingsChanged(subscription), {
			wrapper: mockAppRoot()
				.withRouter({ getRouteName: () => route, getRouteParameters: () => ({ name: rid }) })
				.build(),
		});
		expect(listeners.size).toBe(2);
	});

	it('retires the old stream on rename without discarding pending Matrix messages', () => {
		Rooms.state.store(createFakeRoom({ _id: rid, t: type, name: 'old-name' }));
		LegacyRoomManager.open({ typeName: `${type}old-name`, rid });
		enqueueMatrixText(
			{ id: 'pending', rid, uid: 'john.doe', text: 'draft' },
			() => Promise.reject(new Error('offline')),
			() => 'offline',
		);
		const subscription = createFakeSubscription({ rid, t: type, name, fname, open: true });
		renderHook(() => useRedirectOnSettingsChanged(subscription), {
			wrapper: mockAppRoot()
				.withRouter({ getRouteName: () => route, getRouteParameters: () => ({ name: 'old-name' }) })
				.build(),
		});
		expect(listeners.size).toBe(0);
		expect(LegacyRoomManager.getOpenedRoomByRid(rid)).toBeUndefined();
		expect(hasMatrixPending('pending')).toBe(true);
	});
});
