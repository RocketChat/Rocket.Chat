import type { IRoom, ISubscription } from '@rocket.chat/core-typings';

import { createFakeRoom, createFakeSubscription } from '../../tests/mocks/data';
import { STORAGE_KEYS } from '../lib/sdk/storage';
import { Rooms, Subscriptions } from '../stores';
import { SubscriptionsCachedStore } from './SubscriptionsCachedStore';

jest.mock('localforage', () => ({
	config: jest.fn(),
	getItem: jest.fn().mockResolvedValue(null),
	setItem: jest.fn().mockResolvedValue(undefined),
	removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/SDKClient', () => ({
	sdk: {
		call: jest.fn().mockResolvedValue({ update: [], remove: [] }),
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

const buildSubscription = (overrides: Partial<ISubscription> = {}): ISubscription =>
	({
		_id: 'sub-id',
		rid: 'room-id',
		u: { _id: 'user-id', username: 'user' },
		name: 'General',
		fname: 'General Room',
		t: 'c',
		ts: new Date('2026-01-01T00:00:00Z'),
		ls: new Date('2026-01-01T00:00:00Z'),
		open: true,
		alert: false,
		unread: 0,
		userMentions: 0,
		groupMentions: 0,
		_updatedAt: new Date('2026-01-01T00:00:00Z'),
		...overrides,
	}) as ISubscription;

const mapThroughStore = async (subscription: ISubscription) => {
	await SubscriptionsCachedStore.upsertSubscription(subscription);
	return Subscriptions.useStore.getState().get(subscription._id);
};

describe('SubscriptionsCachedStore mapRecord', () => {
	beforeEach(() => {
		Rooms.useStore.getState().replaceAll([]);
		Subscriptions.useStore.getState().replaceAll([]);
	});

	it('fills room-derived fields with defaults when the room is not in the store', async () => {
		const subscription = buildSubscription();

		const mapped = await mapThroughStore(subscription);

		expect(mapped).toEqual({
			...subscription,
			lowerCaseName: 'general',
			lowerCaseFName: 'general room',
			encrypted: undefined,
			description: undefined,
			cl: undefined,
			topic: undefined,
			announcement: undefined,
			broadcast: undefined,
			archived: undefined,
			avatarETag: undefined,
			retention: undefined,
			lastMessage: undefined,
			teamId: undefined,
			teamMain: undefined,
			uids: undefined,
			usernames: undefined,
			usersCount: 0,
			v: undefined,
			transcriptRequest: undefined,
			servedBy: undefined,
			onHold: undefined,
			tags: undefined,
			closedAt: undefined,
			metrics: undefined,
			muted: undefined,
			waitingResponse: undefined,
			responseBy: undefined,
			priorityId: undefined,
			slaId: undefined,
			priorityWeight: 99,
			estimatedWaitingTimeQueue: 9999999,
			livechatData: undefined,
			departmentId: undefined,
			ts: subscription.ts,
			source: undefined,
			queuedAt: undefined,
			federated: undefined,
			xmppFederation: undefined,
			lm: subscription.ts,
		});
		expect(mapped).not.toHaveProperty('federation');
	});

	it('copies the room fields onto the subscription when the room is in the store', async () => {
		const room = {
			_id: 'room-id',
			t: 'l',
			ts: new Date('2025-06-01T00:00:00Z'),
			lm: new Date('2026-02-01T00:00:00Z'),
			encrypted: true,
			description: 'desc',
			cl: true,
			topic: 'topic',
			announcement: 'announcement',
			broadcast: true,
			archived: true,
			avatarETag: 'etag',
			retention: { enabled: true },
			lastMessage: { _id: 'msg-id', msg: 'hi' },
			teamId: 'team-id',
			teamMain: true,
			uids: ['u1'],
			usernames: ['user1'],
			usersCount: 7,
			v: { _id: 'visitor-id', token: 'token' },
			transcriptRequest: { email: 'a@b.c' },
			servedBy: { _id: 'agent-id' },
			onHold: true,
			tags: ['tag'],
			closedAt: new Date('2026-03-01T00:00:00Z'),
			metrics: { v: {} },
			muted: ['muted-user'],
			waitingResponse: true,
			responseBy: { _id: 'agent-id' },
			priorityId: 'priority-id',
			slaId: 'sla-id',
			priorityWeight: 3,
			estimatedWaitingTimeQueue: 120,
			livechatData: { field: 'value' },
			departmentId: 'dept-id',
			source: { type: 'widget' },
			queuedAt: new Date('2026-01-15T00:00:00Z'),
			federated: false,
			xmppFederation: { version: 1, role: 'host', origin: 'example.com' },
		} as unknown as IRoom;
		Rooms.useStore.getState().store(room);
		const subscription = buildSubscription();

		const mapped = await mapThroughStore(subscription);

		expect(mapped).toEqual({
			...subscription,
			lowerCaseName: 'general',
			lowerCaseFName: 'general room',
			encrypted: true,
			description: 'desc',
			cl: true,
			topic: 'topic',
			announcement: 'announcement',
			broadcast: true,
			archived: true,
			avatarETag: 'etag',
			retention: { enabled: true },
			lastMessage: { _id: 'msg-id', msg: 'hi' },
			teamId: 'team-id',
			teamMain: true,
			uids: ['u1'],
			usernames: ['user1'],
			usersCount: 7,
			v: { _id: 'visitor-id', token: 'token' },
			transcriptRequest: { email: 'a@b.c' },
			servedBy: { _id: 'agent-id' },
			onHold: true,
			tags: ['tag'],
			closedAt: new Date('2026-03-01T00:00:00Z'),
			metrics: { v: {} },
			muted: ['muted-user'],
			waitingResponse: true,
			responseBy: { _id: 'agent-id' },
			priorityId: 'priority-id',
			slaId: 'sla-id',
			priorityWeight: 3,
			estimatedWaitingTimeQueue: 120,
			livechatData: { field: 'value' },
			departmentId: 'dept-id',
			ts: new Date('2025-06-01T00:00:00Z'),
			source: { type: 'widget' },
			queuedAt: new Date('2026-01-15T00:00:00Z'),
			federated: false,
			xmppFederation: { version: 1, role: 'host', origin: 'example.com' },
			lm: new Date('2026-02-01T00:00:00Z'),
		});
	});

	it('turns a false broadcast into undefined and keeps a zero usersCount', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', broadcast: false, usersCount: 0 } as unknown as IRoom);

		const mapped = await mapThroughStore(buildSubscription());

		expect(mapped?.broadcast).toBeUndefined();
		expect(mapped?.usersCount).toBe(0);
	});

	it('falls back to the default priority weight and waiting time when the room has falsy values', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'l', priorityWeight: 0, estimatedWaitingTimeQueue: 0 } as unknown as IRoom);

		const mapped = await mapThroughStore(buildSubscription());

		expect(mapped?.priorityWeight).toBe(99);
		expect(mapped?.estimatedWaitingTimeQueue).toBe(9999999);
	});

	it('uses the subscription ts when the room has none', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c' } as unknown as IRoom);
		const subscription = buildSubscription();

		const mapped = await mapThroughStore(subscription);

		expect(mapped?.ts).toEqual(subscription.ts);
	});

	it('lowercases fname for lowerCaseName when the subscription has a parent room', async () => {
		const mapped = await mapThroughStore(buildSubscription({ prid: 'parent-id', name: 'Discussion-Id', fname: 'My Discussion' }));

		expect(mapped?.lowerCaseName).toBe('my discussion');
		expect(mapped?.lowerCaseFName).toBe('my discussion');
	});

	it('uses name for both lowercased names when fname is missing', async () => {
		const mapped = await mapThroughStore(buildSubscription({ name: 'OnlyName', fname: undefined }));

		expect(mapped?.lowerCaseName).toBe('onlyname');
		expect(mapped?.lowerCaseFName).toBe('onlyname');
	});

	it('adds the federation field for native federated rooms', async () => {
		const federation = { mrid: '!room:example.com', origin: 'example.com' };
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', federated: true, federation } as unknown as IRoom);

		const mapped = await mapThroughStore(buildSubscription());

		expect(mapped).toHaveProperty('federation', federation);
	});

	it('omits the federation field for federated rooms without federation data', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', federated: true } as unknown as IRoom);

		const mapped = await mapThroughStore(buildSubscription());

		expect(mapped).not.toHaveProperty('federation');
	});

	it('sets lm to the last read date when it is later than the last room update', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', lm: new Date('2026-02-01T00:00:00Z') } as unknown as IRoom);

		const mapped = await mapThroughStore(buildSubscription({ lr: new Date('2026-03-01T00:00:00Z') }));

		expect(mapped?.lm).toEqual(new Date('2026-03-01T00:00:00Z'));
	});

	it('sets lm to the last room update when it is later than the last read date', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', lm: new Date('2026-02-01T00:00:00Z') } as unknown as IRoom);

		const mapped = await mapThroughStore(buildSubscription({ lr: new Date('2026-01-15T00:00:00Z') }));

		expect(mapped?.lm).toEqual(new Date('2026-02-01T00:00:00Z'));
	});

	it('falls back to the room ts for lm when neither the room lm nor the subscription ts exist', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', ts: new Date('2025-06-01T00:00:00Z') } as unknown as IRoom);

		const mapped = await mapThroughStore(buildSubscription({ ts: undefined }));

		expect(mapped?.lm).toEqual(new Date('2025-06-01T00:00:00Z'));
	});

	it('uses the last read date for lm when there is no room update date at all', async () => {
		const mapped = await mapThroughStore(buildSubscription({ ts: undefined, lr: new Date('2026-03-01T00:00:00Z') }));

		expect(mapped?.lm).toEqual(new Date('2026-03-01T00:00:00Z'));
	});

	it('handles string and numeric timestamps for lr and lastRoomUpdate without throwing', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', lm: '2026-02-01T00:00:00Z' } as unknown as IRoom);

		const withStringLr = await mapThroughStore(buildSubscription({ lr: '2026-03-01T00:00:00Z' as unknown as Date }));
		expect(withStringLr?.lm).toEqual(new Date('2026-03-01T00:00:00Z'));

		const withNumericLr = await mapThroughStore(buildSubscription({ lr: Date.parse('2026-01-15T00:00:00Z') as unknown as Date }));
		expect(withNumericLr?.lm).toEqual(new Date('2026-02-01T00:00:00Z'));
	});

	it('ignores an invalid lr date when lastRoomUpdate is valid', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', lm: new Date('2026-02-01T00:00:00Z') } as unknown as IRoom);

		const mapped = await mapThroughStore(buildSubscription({ lr: 'not-a-date' as unknown as Date }));

		expect(mapped?.lm).toEqual(new Date('2026-02-01T00:00:00Z'));
	});

	it('normalizes string and numeric room.lm to a Date when subscription.lr is absent', async () => {
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', lm: '2026-02-01T00:00:00Z' } as unknown as IRoom);
		const withStringLm = await mapThroughStore(buildSubscription({ lr: undefined }));
		expect(withStringLm?.lm).toBeInstanceOf(Date);
		expect(withStringLm?.lm).toEqual(new Date('2026-02-01T00:00:00Z'));

		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', lm: Date.parse('2026-02-02T00:00:00Z') } as unknown as IRoom);
		const withNumericLm = await mapThroughStore(buildSubscription({ lr: undefined }));
		expect(withNumericLm?.lm).toBeInstanceOf(Date);
		expect(withNumericLm?.lm).toEqual(new Date('2026-02-02T00:00:00Z'));
	});

	it('falls back to subscription.ts or room.ts when room.lm is invalid', async () => {
		const subTs = new Date('2026-01-20T00:00:00Z');
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', lm: 'not-a-date' } as unknown as IRoom);
		const fromSubTs = await mapThroughStore(buildSubscription({ lr: undefined, ts: subTs }));
		expect(fromSubTs?.lm).toEqual(subTs);

		const roomTs = new Date('2025-06-01T00:00:00Z');
		Rooms.useStore.getState().store({ _id: 'room-id', t: 'c', lm: 'not-a-date', ts: roomTs } as unknown as IRoom);
		const fromRoomTs = await mapThroughStore(buildSubscription({ lr: undefined, ts: undefined }));
		expect(fromRoomTs?.lm).toEqual(roomTs);
	});
});

describe('SubscriptionsCachedStore', () => {
	// The store read the disk when the module loaded: a logout drops that read, so each test reads its own cache.
	beforeEach(async () => {
		jest.requireMock('../lib/SDKClient').sdk.rest.get.mockReset();
		SubscriptionsCachedStore.clearCacheOnLogout();
		await new Promise((resolve) => setTimeout(resolve, 0));
	});

	afterEach(() => SubscriptionsCachedStore.release());

	it('should restore a direct message from the cache with the members of its room', async () => {
		const { getItem } = jest.requireMock('localforage');
		const subscription = createFakeSubscription({ _id: 'subscription-id', rid: 'dm-id', t: 'd' });
		Rooms.useStore.getState().store(createFakeRoom({ _id: 'dm-id', t: 'd', uids: ['me', 'other'] }));
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
		getItem.mockResolvedValue({ version: Number.MAX_SAFE_INTEGER, token: 'token', records: [subscription], updatedAt: new Date() });

		await SubscriptionsCachedStore.init();

		expect(Subscriptions.useStore.getState().get('subscription-id')).toMatchObject({ uids: ['me', 'other'] });
	});

	it('normalizes serialized lm, lr, and ts when restoring from cache before rooms are loaded', async () => {
		const { getItem } = jest.requireMock('localforage');
		Rooms.useStore.getState().replaceAll([]);
		const subscription = {
			...createFakeSubscription({ _id: 'early-sub', rid: 'missing-room', t: 'c' }),
			lm: '2026-02-01T00:00:00Z',
			lr: '2026-03-01T00:00:00Z',
			ts: '2026-01-01T00:00:00Z',
		};
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
		getItem.mockResolvedValue({ version: Number.MAX_SAFE_INTEGER, token: 'token', records: [subscription], updatedAt: new Date() });

		await SubscriptionsCachedStore.init();

		const restored = Subscriptions.useStore.getState().get('early-sub');
		expect(restored?.lm).toBeInstanceOf(Date);
		expect(restored?.lm).toEqual(new Date('2026-02-01T00:00:00Z'));
		expect(restored?.lr).toBeInstanceOf(Date);
		expect(restored?.lr).toEqual(new Date('2026-03-01T00:00:00Z'));
		expect(restored?.ts).toBeInstanceOf(Date);
		expect(restored?.ts).toEqual(new Date('2026-01-01T00:00:00Z'));
	});

	const cacheWithDrafts = (records: unknown[]) => {
		const { getItem } = jest.requireMock('localforage');
		Rooms.useStore.getState().store(createFakeRoom({ _id: 'e2e-id', t: 'p', encrypted: true, uids: ['me', 'other'] }));
		localStorage.setItem(STORAGE_KEYS.LOGIN_TOKEN, 'token');
		getItem.mockResolvedValue({ version: Number.MAX_SAFE_INTEGER, token: 'token', records, updatedAt: new Date() });
	};

	it('puts back the drafts that the cache left out of encrypted rooms, with one request for all rooms', async () => {
		const { sdk } = jest.requireMock('../lib/SDKClient');
		const drafted = createFakeSubscription({ _id: 'drafted-id', rid: 'e2e-id', t: 'p' });
		const cleared = createFakeSubscription({ _id: 'cleared-id', rid: 'cleared-room-id', t: 'p' });
		const gone = createFakeSubscription({ _id: 'gone-id', rid: 'gone-room-id', t: 'p' });
		cacheWithDrafts([
			{ ...drafted, hadDraft: true },
			{ ...cleared, hadDraft: true },
			{ ...gone, hadDraft: true },
		]);
		const drafts = { draft: 'okapi draft', threadDrafts: { 'thread-id': 'okapi thread draft' } };
		sdk.rest.get.mockImplementation(async (path: string) =>
			path === '/v1/subscriptions.get' ? { update: [{ ...drafted, ...drafts, name: 'renamed on the server' }, cleared], remove: [] } : {},
		);

		await SubscriptionsCachedStore.init();

		expect(sdk.rest.get.mock.calls.filter(([path]: [string]) => path === '/v1/subscriptions.get')).toEqual([['/v1/subscriptions.get', {}]]);
		const restored = Subscriptions.useStore.getState().get('drafted-id');
		expect(restored).toMatchObject({ ...drafts, encrypted: true, uids: ['me', 'other'], name: drafted.name });
		expect(restored).not.toHaveProperty('hadDraft');
		expect(Subscriptions.useStore.getState().get('cleared-id')).not.toHaveProperty('hadDraft');
		expect(Subscriptions.useStore.getState().get('gone-id')).toHaveProperty('hadDraft', true);
	});

	it('keeps the marks of the left-out drafts when the request fails', async () => {
		const { sdk } = jest.requireMock('../lib/SDKClient');
		const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
		const drafted = createFakeSubscription({ _id: 'drafted-id', rid: 'e2e-id', t: 'p' });
		cacheWithDrafts([{ ...drafted, hadDraft: true }]);
		const error = new Error('offline');
		sdk.rest.get.mockRejectedValue(error);

		await SubscriptionsCachedStore.init();

		expect(Subscriptions.useStore.getState().get('drafted-id')).toHaveProperty('hadDraft', true);
		expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('drafts'), error);
		consoleError.mockRestore();
	});
});
