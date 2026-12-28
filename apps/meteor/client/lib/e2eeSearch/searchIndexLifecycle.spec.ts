import type { IMessage } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';

import { createFakeSearchIndexBackend } from '../../../tests/mocks/client/fakeSearchIndexBackend';
import { generate } from '../e2ee/crypto/rsa';
import { createSearchIndexRuntime, toSearchIndexRooms } from './searchIndexRuntime';
import { createSearchIndexSession } from './searchIndexSession';
import { createSearchIndexWriter } from './searchIndexWriter';

// The lifecycle rules, with the real session, writer and runtime over the FakeBackend.

type Subscription = { rid: string; encrypted?: boolean; lm?: Date };

const message = (id: string, rid: string, text: string, encrypted = true): IMessage =>
	({
		_id: id,
		rid,
		msg: text,
		u: { _id: 'u1', username: 'alice' },
		ts: new Date('2026-10-26T12:00:00Z'),
		_updatedAt: new Date('2026-10-26T12:00:00Z'),
		...(encrypted && { t: 'e2e', e2e: 'done' }),
	}) as unknown as IMessage;

let privateKey: CryptoKey;

beforeAll(async () => {
	privateKey = (await generate()).privateKey;
});

const disposers: Array<() => void> = [];

afterEach(() => {
	disposers.splice(0).forEach((dispose) => dispose());
});

const setup = async (
	subscriptions: Subscription[] = [{ rid: 'r1', encrypted: true }],
	{ userId = 'u1', whenRoomsReady }: { userId?: string; whenRoomsReady?: () => Promise<void> } = {},
) => {
	const backend = createFakeSearchIndexBackend();
	// A wipe closes the index, in the FakeBackend and in the desktop app (the bridge wipe ends the session).
	const wipe = jest.spyOn(backend, 'wipe');
	const removeRoom = jest.spyOn(backend, 'removeRoom');

	const emitter = new Emitter<{ E2E_STATE_CHANGED: { prevState: string; nextState: string } }>();
	const setState = (nextState: string) => emitter.emit('E2E_STATE_CHANGED', { prevState: '', nextState });

	const session = createSearchIndexSession(
		{
			on: (type, handler) => emitter.on(type, handler),
			getUserId: () => userId,
			getPrivateKey: () => privateKey,
		},
		{ getBackend: () => backend },
	);
	const writer = createSearchIndexWriter({ getBackend: () => session.getActiveBackend(), delayMs: 0 });
	const runtime = createSearchIndexRuntime({
		session,
		writer,
		syncMessages: jest.fn(async () => ({ updated: [], deleted: [] })),
		decryptMessage: async (decrypted) => decrypted,
		// The server of these specs has no history, so the rows that they index live must not wait for it.
		getMaxAgeMs: () => 0,
		getRooms: () => toSearchIndexRooms(subscriptions),
		getSubscribedRids: () => new Set(subscriptions.map((sub) => sub.rid)),
		...(whenRoomsReady && { whenRoomsReady }),
	});

	const login = async () => {
		setState('READY');
		await session.whenSettled();
		await runtime.whenSettled();
	};

	const index = async (...messages: IMessage[]) => {
		messages.forEach((item) => writer.index(item));
		await writer.flush();
	};

	const searchIds = async (text: string) => (await backend.search({ text })).map((hit) => hit.id);

	disposers.push(() => {
		runtime.dispose();
		session.dispose();
		writer.dispose();
	});

	await login();

	return { backend, wipe, removeRoom, session, writer, runtime, setState, login, index, searchIds, subscriptions };
};

describe('search index lifecycle', () => {
	it('keeps the sealed index on logout, so the next login finds the old messages', async () => {
		const { wipe, setState, login, index, searchIds, session } = await setup();
		await index(message('m1', 'r1', 'quokka sealed'));

		setState('DISABLED');
		expect(session.getActiveBackend()).toBeUndefined();
		await login();

		expect(wipe).not.toHaveBeenCalled();
		expect(await searchIds('quokka')).toEqual(['m1']);
	});

	it('removes the rows of a room when its subscription is removed', async () => {
		const { removeRoom, index, searchIds, runtime, subscriptions } = await setup([
			{ rid: 'r1', encrypted: true },
			{ rid: 'r2', encrypted: true },
		]);
		await index(message('m1', 'r1', 'ocelot left'), message('m2', 'r2', 'ocelot stays'));

		subscriptions.splice(0, 1);
		await runtime.onRoomRemoved('r1');

		expect(removeRoom).toHaveBeenCalledWith('r1');
		expect(await searchIds('ocelot')).toEqual(['m2']);
	});

	it('removes also the documents of the room that were still queued', async () => {
		const { writer, runtime, searchIds } = await setup();
		writer.index(message('m1', 'r1', 'queued lynx'));

		await runtime.onRoomRemoved('r1');
		await writer.flush();

		expect(await searchIds('lynx')).toEqual([]);
	});

	it('stops indexing a room that is no longer encrypted and keeps its rows', async () => {
		const { removeRoom, wipe, index, searchIds, subscriptions } = await setup();
		await index(message('m1', 'r1', 'tapir before'));

		subscriptions[0].encrypted = false;
		await index(message('m2', 'r1', 'tapir after', false));

		expect(removeRoom).not.toHaveBeenCalled();
		expect(wipe).not.toHaveBeenCalled();
		expect(await searchIds('tapir')).toEqual(['m1']);
	});

	// The user left a room while the index was closed (app closed, logged out, E2EE locked). No removal event
	// reaches the index, so the open removes each indexed room that has no subscription.
	it('removes at open the rooms that the user left while the index was closed', async () => {
		const { setState, login, index, searchIds, subscriptions, removeRoom } = await setup([
			{ rid: 'r1', encrypted: true },
			{ rid: 'r2', encrypted: true },
			{ rid: 'r3', encrypted: true },
		]);
		await index(message('m1', 'r1', 'margay left'), message('m2', 'r2', 'margay stays'), message('m3', 'r3', 'margay unencrypted'));
		setState('DISABLED');

		subscriptions.splice(0, 1);
		subscriptions[1].encrypted = false;
		await login();

		expect(removeRoom.mock.calls).toEqual([['r1']]);
		expect(await searchIds('margay')).toEqual(['m2', 'm3']);
	});

	it('waits for the subscription list before it removes rooms at open', async () => {
		let ready: Promise<void> = Promise.resolve();
		const subscriptions: Subscription[] = [{ rid: 'r1', encrypted: true }];
		const { setState, session, runtime, index, searchIds, removeRoom } = await setup(subscriptions, { whenRoomsReady: () => ready });
		await index(message('m1', 'r1', 'serval kept'));
		setState('DISABLED');

		// After a reload the subscription store starts empty and fills from the cache or the server.
		let markReady = (): void => undefined;
		ready = new Promise((resolve) => {
			markReady = resolve;
		});
		subscriptions.splice(0, 1);
		setState('READY');
		await session.whenSettled();
		await Promise.resolve();
		expect(removeRoom).not.toHaveBeenCalled();

		subscriptions.push({ rid: 'r1', encrypted: true });
		markReady();
		await runtime.whenSettled();

		expect(removeRoom).not.toHaveBeenCalled();
		expect(await searchIds('serval')).toEqual(['m1']);
	});
});
