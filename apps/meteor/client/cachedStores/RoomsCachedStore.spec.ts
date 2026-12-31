import { createFakeRoom, createFakeSubscription } from '../../tests/mocks/data';
import { STORAGE_KEYS } from '../lib/sdk/storage';
import { Rooms, Subscriptions } from '../stores';
import { RoomsCachedStore } from './RoomsCachedStore';
import { SubscriptionsCachedStore } from './SubscriptionsCachedStore';

const mockSetItem = jest.fn();
const mockCall = jest.fn();

jest.mock('localforage', () => ({
	config: jest.fn(),
	getItem: jest.fn().mockResolvedValue(null),
	setItem: (...args: unknown[]) => mockSetItem(...args),
	removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/SDKClient', () => ({
	sdk: {
		call: (...args: unknown[]) => mockCall(...args),
		stream: jest.fn(() => ({ stop: jest.fn() })),
		rest: { get: jest.fn() },
	},
}));

jest.mock('../lib/sdk/ddpSdk', () => ({
	getDdpSdk: () => ({
		connection: { status: 'connected', on: jest.fn(() => () => undefined) },
		account: { onLogin: jest.fn(() => () => undefined), onLogout: jest.fn(() => () => undefined) },
	}),
}));

const mockGetItem = jest.requireMock('localforage').getItem as jest.Mock;

// A stream event on the subscriptions is what makes the store save after the rooms were merged.
const emitSubscriptionChange = async (subscription: unknown) => {
	const { sdk } = jest.requireMock('../lib/SDKClient');
	const call = sdk.stream.mock.calls.find(([, [name]]: [string, string[]]) => name.endsWith('subscriptions-changed'));
	await call[2]('changed', subscription);
};

describe('RoomsCachedStore', () => {
	beforeEach(() => {
		jest.useFakeTimers();
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
		mockSetItem.mockReset().mockResolvedValue(undefined);
		mockGetItem.mockReset().mockResolvedValue(null);
	});

	afterEach(async () => {
		await Promise.all([SubscriptionsCachedStore.release(), RoomsCachedStore.release()]);
		jest.useRealTimers();
	});

	it('keeps the draft off the disk until the rooms are known, and writes it once its room is known to be plain', async () => {
		const room = createFakeRoom({ _id: 'plain-room', t: 'p' });
		const subscription = createFakeSubscription({ _id: 'plain-sub', rid: 'plain-room', t: 'p', draft: 'okapi draft' });
		mockCall.mockImplementation(async (method: string) => (method === 'subscriptions/get' ? [subscription] : [room]));

		await SubscriptionsCachedStore.init();
		await jest.advanceTimersByTimeAsync(1000);
		const before = mockSetItem.mock.calls.filter(([name]) => name === 'subscriptions').at(-1)?.[1] as { records: unknown[] };
		expect(JSON.stringify(before.records)).not.toContain('okapi');

		await RoomsCachedStore.init();
		await emitSubscriptionChange(subscription);
		await jest.advanceTimersByTimeAsync(1000);

		const after = mockSetItem.mock.calls.filter(([name]) => name === 'subscriptions').at(-1)?.[1] as { records: unknown[] };
		expect(Subscriptions.useStore.getState().get('plain-sub')).toHaveProperty('encrypted', false);
		expect(JSON.stringify(after.records)).toContain('okapi draft');
	});

	it('rewrites the cached subscriptions once the rooms say that one is encrypted, so its draft is not left on disk', async () => {
		const room = createFakeRoom({ _id: 'e2e-room', t: 'p', encrypted: true });
		const subscription = createFakeSubscription({ _id: 'e2e-sub', rid: 'e2e-room', t: 'p', draft: 'okapi draft' });
		mockCall.mockImplementation(async (method: string) => (method === 'subscriptions/get' ? [subscription] : [room]));

		await SubscriptionsCachedStore.init();
		await jest.advanceTimersByTimeAsync(1000);
		expect(Subscriptions.useStore.getState().get('e2e-sub')).toHaveProperty('draft', 'okapi draft');

		await RoomsCachedStore.init();
		await jest.advanceTimersByTimeAsync(1000);

		expect(Rooms.useStore.getState().get('e2e-room')).toBeDefined();
		const written = mockSetItem.mock.calls.filter(([name]) => name === 'subscriptions').at(-1)?.[1] as { records: unknown[] };
		expect(JSON.stringify(written.records)).not.toContain('okapi');
		expect(Subscriptions.useStore.getState().get('e2e-sub')).toHaveProperty('draft', 'okapi draft');
	});

	it('rewrites the cached subscriptions when a room that was plain turns encrypted', async () => {
		const room = createFakeRoom({ _id: 'turning-room', t: 'p' });
		const subscription = createFakeSubscription({ _id: 'turning-sub', rid: 'turning-room', t: 'p', draft: 'okapi draft' });
		mockCall.mockImplementation(async (method: string) => (method === 'subscriptions/get' ? [subscription] : [room]));
		const { sdk } = jest.requireMock('../lib/SDKClient');
		sdk.stream.mockClear();

		await SubscriptionsCachedStore.init();
		await RoomsCachedStore.init();
		await emitSubscriptionChange(subscription);
		await jest.advanceTimersByTimeAsync(1000);
		const roomsStream = sdk.stream.mock.calls.find(([, [name]]: [string, string[]]) => name.endsWith('rooms-changed'));
		await roomsStream[2]('changed', { ...room, encrypted: true });
		await jest.advanceTimersByTimeAsync(1000);

		const written = mockSetItem.mock.calls.filter(([name]) => name === 'subscriptions').at(-1)?.[1] as { records: unknown[] };
		expect(JSON.stringify(written.records)).not.toContain('okapi');
	});

	// The debounced save of a store returns nothing until it first fires, so these cases need stores that never saved.
	const freshStores = async (cache: Record<string, unknown> = {}) => {
		jest.resetModules();
		jest.requireMock('localforage').getItem.mockImplementation(async (name: string) => cache[name] ?? null);
		return {
			...(await import('./RoomsCachedStore')),
			...(await import('./SubscriptionsCachedStore')),
			...(await import('../stores')),
		};
	};

	const lastWrittenSubscriptions = () =>
		(mockSetItem.mock.calls.filter(([name]) => name === 'subscriptions').at(-1)?.[1] as { records: unknown[] }).records;

	it('rewrites the cached subscriptions when the rooms load before the first save of the subscriptions fires', async () => {
		const room = createFakeRoom({ _id: 'early-room', t: 'p', encrypted: true });
		const subscription = createFakeSubscription({ _id: 'early-sub', rid: 'early-room', t: 'p', draft: 'okapi draft' });
		mockCall.mockImplementation(async (method: string) => (method === 'subscriptions/get' ? [subscription] : [room]));

		const { SubscriptionsCachedStore, RoomsCachedStore, Rooms } = await freshStores();

		await SubscriptionsCachedStore.init();
		await RoomsCachedStore.init();
		await jest.advanceTimersByTimeAsync(2000);

		expect(Rooms.useStore.getState().get('early-room')).toBeDefined();
		expect(JSON.stringify(lastWrittenSubscriptions())).not.toContain('okapi');
	});

	it('rewrites the cached subscriptions when the rooms come from the cache before the subscriptions wrote anything', async () => {
		const room = createFakeRoom({ _id: 'cached-room', t: 'p', encrypted: true });
		const subscription = createFakeSubscription({ _id: 'cached-sub', rid: 'cached-room', t: 'p', draft: 'okapi draft' });
		mockCall.mockImplementation(async (method: string) => (method === 'subscriptions/get' ? [subscription] : { update: [], remove: [] }));

		const { SubscriptionsCachedStore, RoomsCachedStore, Rooms } = await freshStores({
			rooms: { version: Number.MAX_SAFE_INTEGER, token: 'token', records: [room], updatedAt: new Date() },
		});

		await SubscriptionsCachedStore.init();
		await RoomsCachedStore.init();
		await jest.advanceTimersByTimeAsync(2000);

		expect(Rooms.useStore.getState().get('cached-room')).toBeDefined();
		expect(JSON.stringify(lastWrittenSubscriptions())).not.toContain('okapi');
	});

	it('merges serialized string lm values without throwing when subscription cache loads before room cache', async () => {
		const room = { ...createFakeRoom({ _id: 'seq-room', t: 'c' }), lm: '2026-02-01T00:00:00Z' };
		const subscription = { ...createFakeSubscription({ _id: 'seq-sub', rid: 'seq-room', t: 'c' }), lm: '2026-01-15T00:00:00Z' };
		mockCall.mockImplementation(async () => ({ update: [], remove: [] }));

		const { SubscriptionsCachedStore, RoomsCachedStore, Rooms, Subscriptions } = await freshStores({
			subscriptions: { version: Number.MAX_SAFE_INTEGER, token: 'token', records: [subscription], updatedAt: new Date() },
			rooms: { version: Number.MAX_SAFE_INTEGER, token: 'token', records: [room], updatedAt: new Date() },
		});

		await SubscriptionsCachedStore.init();
		await RoomsCachedStore.init();

		const cachedRoom = Rooms.useStore.getState().get('seq-room');
		expect(cachedRoom?.lm).toBeInstanceOf(Date);
		expect(cachedRoom?.lm).toEqual(new Date('2026-02-01T00:00:00Z'));

		const mergedSub = Subscriptions.useStore.getState().get('seq-sub');
		expect(mergedSub?.lm).toBeInstanceOf(Date);
		expect(mergedSub?.lm).toEqual(new Date('2026-02-01T00:00:00Z'));
	});
});
