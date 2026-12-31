import type { IMessage, ISubscription } from '@rocket.chat/core-typings';
import { renderHook } from '@testing-library/react';

import { createFakeMessage, createFakeSubscription } from '../../../../tests/mocks/data';
import { e2eSearchIndexRuntime } from '../../../lib/e2eeSearch/e2eSearchIndex';
import { LegacyRoomManager } from '../../../lib/LegacyRoomManager';
import { Messages } from '../../../stores';
import { useClearRemovedRoomsHistory } from './useClearRemovedRoomsHistory';

const mockNotify = jest.fn();
const mockStream = jest.fn();
jest.mock('@rocket.chat/ui-contexts', () => ({ ...jest.requireActual('@rocket.chat/ui-contexts'), useStream: () => mockNotify }));
jest.mock('../../../lib/SDKClient', () => ({ sdk: { stream: (...args: unknown[]) => mockStream(...args), stop: jest.fn() } }));
jest.mock('../../../lib/e2eeSearch/e2eSearchIndex', () => ({ e2eSearchIndexRuntime: { onRoomRemoved: jest.fn() } }));
jest.mock('../../../lib/rooms/roomCoordinator', () => ({
	roomCoordinator: { getRoomDirectives: () => ({ findRoom: (name: string) => ({ name }) }) },
}));
jest.mock('../../../lib/onClientMessageReceived', () => ({ onClientMessageReceived: (message: IMessage) => message }));
jest.mock('../../../lib/getUserPreference', () => ({ getUserPreference: jest.fn() }));
jest.mock('../../../lib/user', () => ({ getUserId: () => 'reader' }));
jest.mock('../../../lib/toast', () => ({ dispatchToastMessage: jest.fn() }));
jest.mock('../../../lib/utils/fireGlobalEvent', () => ({ fireGlobalEvent: jest.fn() }));

const room = { rid: 'private-id', typeName: 'pinternal-matrix-name' };
const other = { rid: 'other-id', typeName: 'pProject' };
const subscription = createFakeSubscription({ rid: room.rid, t: 'p', name: 'internal-matrix-name', fname: 'Project' });

type Receive = (message: IMessage) => Promise<void>;
const listeners = new Map<string, Receive>();
let notify: (event: 'removed' | 'updated', data: ISubscription) => void;
let ready: Promise<void>;

beforeEach(() => {
	ready = Promise.resolve();
	mockNotify.mockImplementation((_key, callback) => {
		notify = callback;
		return () => undefined;
	});
	mockStream.mockImplementation((name: string, [rid]: string[], receive: Receive) => {
		const acknowledged = ready;
		if (name === 'room-messages') listeners.set(rid, receive);
		return {
			onChange: (callback: (event: { msg: string }) => void) =>
				acknowledged.then(
					() => callback({ msg: 'ready' }),
					() => callback({ msg: 'nosub' }),
				),
			stop: () => {
				if (listeners.get(rid) === receive) listeners.delete(rid);
			},
		};
	});
});

afterEach(() => {
	LegacyRoomManager.closeAllRooms();
	listeners.clear();
	Messages.state.replaceAll([]);
});

it('delivers live messages again after the server detaches the old membership, without dropping another room', async () => {
	renderHook(() => useClearRemovedRoomsHistory('reader'));
	LegacyRoomManager.open(room);
	LegacyRoomManager.open(other);
	await ready;
	const before = createFakeMessage({ rid: room.rid, _id: 'before', ts: new Date() });
	await listeners.get(room.rid)?.(before);
	expect(Messages.state.get(before._id)).toBeDefined();
	const unrelated = listeners.get(other.rid);
	listeners.delete(room.rid);
	notify('removed', subscription);
	expect(e2eSearchIndexRuntime.onRoomRemoved).toHaveBeenCalledWith(room.rid);
	expect(Messages.state.get(before._id)).toBeUndefined();
	LegacyRoomManager.open(room);
	await ready;
	const after = createFakeMessage({ rid: room.rid, _id: 'after', ts: new Date() });
	await listeners.get(room.rid)?.(after);
	expect(Messages.state.get(after._id)).toBeDefined();
	expect(listeners.get(other.rid)).toBe(unrelated);
});

it('does not let a delayed acknowledgement of the removed stream enable the replacement composer', async () => {
	renderHook(() => useClearRemovedRoomsHistory('reader'));
	const old = Promise.withResolvers<void>();
	ready = old.promise;
	LegacyRoomManager.open(room);
	notify('removed', subscription);
	const replacement = Promise.withResolvers<void>();
	ready = replacement.promise;
	LegacyRoomManager.open(room);
	const stream = LegacyRoomManager.listenRoomPropsByRid(room.rid, 'streamActive');
	old.resolve();
	await old.promise;
	expect(stream.getSnapshotValue()).toBeFalsy();
	replacement.resolve();
	await ready;
	expect(stream.getSnapshotValue()).toBe(true);
});

it('opens a fresh stream on accept when the invitation did not yet allow messages', async () => {
	const stream = LegacyRoomManager.listenRoomPropsByRid(room.rid, 'streamActive');
	ready = Promise.reject(new Error('not-allowed'));
	LegacyRoomManager.open(room);
	await Promise.resolve();
	expect(stream.getSnapshotValue()).toBeFalsy();

	ready = Promise.resolve();
	LegacyRoomManager.open(room);
	await ready;
	expect(stream.getSnapshotValue()).toBe(true);
});

it('keeps the active stream on an update and leaves omnichannel removal to its own lifecycle', async () => {
	renderHook(() => useClearRemovedRoomsHistory('reader'));
	LegacyRoomManager.open(room);
	await ready;
	const original = listeners.get(room.rid);
	notify('updated', subscription);
	notify('removed', createFakeSubscription({ rid: room.rid, t: 'l' }));
	expect(listeners.get(room.rid)).toBe(original);
});
