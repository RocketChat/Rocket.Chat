import type { IE2EEMessage, IMessage, IRoom, IUserE2EKey } from '@rocket.chat/core-typings';

type Entry = typeof import('../src/e2ee');
type E2ESubscription = import('../src/e2ee').E2ESubscription;
type E2EStorageKey = import('../src/e2ee').E2EStorageKey;

// Only what the scenarios use: the built entry's classes have private fields, which make them different types from the source's.
type Room = { isReady(): boolean; encryptMessage(message: IMessage): Promise<IE2EEMessage> };
type Session = Pick<
	InstanceType<Entry['E2ESession']>,
	| 'startClient'
	| 'stopClient'
	| 'closeClient'
	| 'unlock'
	| 'getState'
	| 'getPasswordToSave'
	| 'decryptMessage'
	| 'decryptFileContent'
	| 'decryptReceivedMessage'
	| 'encryptMessageToSend'
	| 'canDecrypt'
	| 'privateKey'
> & { getInstanceByRoomId(rid: string): Promise<Room | null> };
type Records = Pick<InstanceType<Entry['E2EMemoryRecords']>, 'setRooms' | 'setSubscriptions' | 'getSubscription' | 'getRoom' | 'remove'>;

/** The part of the E2EE entry that the scenarios run, from the source or from the build. */
export type SessionEntry = {
	createE2EE(...args: any[]): Session;
	E2EMemoryRecords: new () => Records;
};

type Device = { userId: string; records: Records };
type User = { public_key?: string; private_key?: string; keys?: IUserE2EKey[] };

/** The E2EE endpoints for one encrypted room, with the same rules as the server, pushing each change to the devices. */
export class FakeServer {
	readonly users: Record<string, User> = {};

	readonly devices = new Set<Device>();

	private room = { _id: 'room', t: 'p', encrypted: true, usersWaitingForE2EKeys: [] } as unknown as IRoom;

	private readonly subscriptions: Record<string, E2ESubscription> = {};

	addMember(userId: string) {
		this.users[userId] ??= {};
		this.subscriptions[userId] = { _id: `sub-${userId}`, rid: 'room', t: 'p' } as unknown as E2ESubscription;
	}

	push() {
		this.devices.forEach(({ userId, records }) => {
			records.setRooms({ ...this.room });
			records.setSubscriptions({ ...this.subscriptions[userId] });
		});
	}

	private wait(userId: string) {
		this.room.usersWaitingForE2EKeys = [...(this.room.usersWaitingForE2EKeys ?? []), { userId, ts: new Date() }];
	}

	private stopWaiting(userId: string) {
		this.room.usersWaitingForE2EKeys = this.room.usersWaitingForE2EKeys?.filter((user) => user.userId !== userId);
	}

	private withoutKey(caller: string) {
		return Object.entries(this.users)
			.filter(
				([id, { public_key }]) => id !== caller && public_key && !this.subscriptions[id].E2EKey && !this.subscriptions[id].E2ESuggestedKey,
			)
			.map(([_id, { public_key, keys }]) => ({ _id, public_key, ...(keys && { keys }) }));
	}

	private readonly failing = new Set<string>();

	failNext(endpoint: string) {
		this.failing.add(endpoint);
	}

	private handle(caller: string, path: string, params: any): unknown {
		const subscription = this.subscriptions[caller];
		const endpoint = path.replace('/v1/e2e.', '');
		if (this.failing.delete(endpoint)) throw new Error('network');
		switch (endpoint) {
			case 'fetchMyKeys':
				return this.users[caller];
			case 'setUserPublicAndPrivateKeys':
				Object.assign(this.users[caller], { public_key: params.public_key, private_key: params.private_key });
				if (!subscription.E2EKey) this.wait(caller);
				return {};
			case 'addUserKey': {
				const user = this.users[caller];
				user.keys ??= [{ type: 'rsa', public_key: user.public_key ?? '', private_key: user.private_key ?? '' }];
				user.keys.push(params);
				return { key: params };
			}
			case 'requestSubscriptionKeys':
				return {};
			case 'setRoomKeyID':
				if (this.room.e2eKeyId) throw new Error('the room has a key');
				this.room.e2eKeyId = params.keyID;
				return {};
			case 'updateGroupKey':
				this.subscriptions[params.uid].E2EKey = params.key;
				this.stopWaiting(params.uid);
				return {};
			case 'resetRoomKey':
				if (params.currentE2eKeyId !== this.room.e2eKeyId) throw new Error('error-room-key-already-reset');
				for (const [id, sub] of Object.entries(this.subscriptions)) {
					if (sub.E2EKey) {
						sub.oldRoomKeys = [{ e2eKeyId: params.currentE2eKeyId, ts: new Date(), E2EKey: sub.E2EKey }, ...(sub.oldRoomKeys ?? [])];
					}
					delete sub.E2EKey;
					delete sub.E2ESuggestedKey;
					if (id !== caller) this.wait(id);
				}
				this.room.e2eKeyId = params.e2eKeyId;
				subscription.E2EKey = params.e2eKey;
				return {};
			case 'getUsersOfRoomWithoutKey':
				return { users: this.withoutKey(caller).map(({ _id, public_key, keys }) => ({ _id, e2e: { public_key, ...(keys && { keys }) } })) };
			case 'fetchUsersWaitingForGroupKey':
				return { usersWaitingForE2EKeys: { room: this.withoutKey(caller) } };
			case 'provideUsersSuggestedGroupKeys':
				for (const { _id, key, oldKeys } of params.usersSuggestedGroupKeys.room) {
					this.subscriptions[_id].E2ESuggestedKey = key;
					if (oldKeys) this.subscriptions[_id].suggestedOldRoomKeys = oldKeys;
				}
				return {};
			case 'acceptSuggestedGroupKey':
				if (!subscription.E2ESuggestedKey) throw new Error('no suggested key');
				subscription.E2EKey = subscription.E2ESuggestedKey;
				delete subscription.E2ESuggestedKey;
				if (subscription.suggestedOldRoomKeys) subscription.oldRoomKeys = subscription.suggestedOldRoomKeys;
				delete subscription.suggestedOldRoomKeys;
				this.stopWaiting(caller);
				return {};
			case 'rejectSuggestedGroupKey':
				delete subscription.E2ESuggestedKey;
				this.wait(caller);
				return {};
			default:
				throw new Error(`unexpected request ${path}`);
		}
	}

	restFor(userId: string) {
		const request = async (path: string, params: unknown) => {
			const result = this.handle(userId, path, params);
			setTimeout(() => this.push());
			return result;
		};
		return { get: request, post: request };
	}
}

export const createDevice = ({ createE2EE, E2EMemoryRecords }: SessionEntry, server: FakeServer, userId: string, options = {}) => {
	const stored = new Map<E2EStorageKey, string>();
	const records = new E2EMemoryRecords();
	const uidListeners: ((uid?: string) => void)[] = [];

	const e2ee = createE2EE(
		{ rest: server.restFor(userId), account: { on: (_event: 'uid', listener: (uid?: string) => void) => uidListeners.push(listener) } },
		{
			records,
			storage: {
				get: async (key: E2EStorageKey) => stored.get(key) ?? null,
				set: async (key: E2EStorageKey, value: string) => void stored.set(key, value),
				remove: async (key: E2EStorageKey) => void stored.delete(key),
			},
			describeFailure: (failure: string) => `failed: ${failure}`,
			...options,
		},
	);
	server.devices.add({ userId, records });
	server.push();
	const setUid = (uid?: string) => uidListeners.forEach((listener) => listener(uid));
	return { e2ee, stored, records, setUid, logout: () => setUid(undefined) };
};

export const until = async (condition: () => unknown, timeout = 5_000) => {
	const end = Date.now() + timeout;
	while (Date.now() < end) {
		if (await condition()) return;
		await new Promise((resolve) => setTimeout(resolve, 5));
	}
	throw new Error('the condition never became true');
};

export const roomReady = async (e2ee: Session) => {
	let room: Room | null = null;
	await until(async () => {
		room = await e2ee.getInstanceByRoomId('room');
		return room?.isReady();
	});
	return room as unknown as Room;
};

export const messageFrom = (username: string, msg: string) =>
	({ _id: `m-${msg}`, rid: 'room', msg, u: { _id: username, username }, ts: new Date(), _updatedAt: new Date() }) as IMessage;

export const asReceived = (message: IE2EEMessage): IE2EEMessage => ({ ...message, msg: '', t: 'e2e', e2e: 'pending' });
