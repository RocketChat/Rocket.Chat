import type { EncryptedMessageContent, IMessage, IRocketChatRecord, ISubscription } from '@rocket.chat/core-typings';
import { isEncryptedMessageContent, isRemovedFileAttachment } from '@rocket.chat/core-typings';
import type { StreamNames } from '@rocket.chat/ddp-client';
import localforage from 'localforage';
import { create, type StoreApi, type UseBoundStore } from 'zustand';

import { withDebouncing } from '../../../lib/utils/highOrderFunctions';
import { hasPendingMethods } from '../../meteor/connection';
import { baseURI } from '../baseURI';
import { onLoggedIn } from '../loggedIn';
import { getDdpSdk } from '../sdk/ddpSdk';
import { STORAGE_KEYS, getStoredItem } from '../sdk/storage';
import { sdk } from '../SDKClient';
import { getUserId } from '../user';
import { getConfig } from '../utils/getConfig';
import { getSubscriptionDraft } from '../utils/getSubscriptionDraft';
import { CachedStoresManager } from './CachedStoresManager';
import type { IDocumentMapStore } from './DocumentMapStore';

type Name = 'rooms' | 'subscriptions' | 'permissions' | 'public-settings' | 'private-settings';

const hasId = <T>(record: T): record is T & { _id: string } => typeof record === 'object' && record !== null && '_id' in record;
const hasUpdatedAt = <T>(record: T): record is T & { _updatedAt: Date } =>
	typeof record === 'object' &&
	record !== null &&
	'_updatedAt' in record &&
	(record as unknown as { _updatedAt: unknown })._updatedAt instanceof Date;
const hasDeletedAt = <T>(record: T): record is T & { _deletedAt: Date } =>
	typeof record === 'object' &&
	record !== null &&
	'_deletedAt' in record &&
	(record as unknown as { _deletedAt: unknown })._deletedAt instanceof Date;
const hasUnserializedUpdatedAt = <T>(record: T): record is T & { _updatedAt: ConstructorParameters<typeof Date>[0] } =>
	typeof record === 'object' &&
	record !== null &&
	'_updatedAt' in record &&
	!((record as unknown as { _updatedAt: unknown })._updatedAt instanceof Date);

// Keeps the drafts of encrypted rooms off the disk. A record whose room is not known yet (`encrypted` undefined) counts as encrypted.
const hasEncryptedRoomDraft = (record: unknown): record is { encrypted?: boolean; draft?: unknown; threadDrafts?: unknown } =>
	typeof record === 'object' &&
	record !== null &&
	(!('encrypted' in record) || record.encrypted !== false) &&
	('draft' in record || 'threadDrafts' in record);

// Marks a cached record whose draft was left out. The sync skips an unchanged record, so the store fetches its draft after a reload.
const DRAFT_OMITTED = 'hadDraft';

const RESTORE_DRAFTS_CAP = 3000;

const RESTORE_RETRY_DELAYS = [5000, 30000, 120000];

const hasOmittedDraft = (record: unknown): boolean =>
	typeof record === 'object' && record !== null && DRAFT_OMITTED in record && record[DRAFT_OMITTED] === true;

// The form of a file id that the server gives (`Random.id`). Another value in a decrypted marker can be plaintext.
const FILE_ID = /^[A-Za-z0-9]{17,24}$/;

// The cache is written to disk (IndexedDB), and the client decrypts end-to-end encrypted last messages in memory.
// Keep only the ciphertext form of an encrypted last message, so the client decrypts it again after a reload.
// An old-format message carried its ciphertext in `msg`, which the decryption replaced: drop it.
const toCacheRecord = <T>(input: T): T => {
	let record = input;
	if (hasEncryptedRoomDraft(record)) {
		const { draft, threadDrafts, ...rest } = record;
		const hadDraft = !!getSubscriptionDraft({ draft, threadDrafts } as Pick<ISubscription, 'draft' | 'threadDrafts'>);
		record = (hadDraft ? { ...rest, [DRAFT_OMITTED]: true } : rest) as T;
	}

	if (typeof record !== 'object' || record === null || !('lastMessage' in record)) {
		return record;
	}

	const { lastMessage } = record;
	if (typeof lastMessage !== 'object' || lastMessage === null || !('t' in lastMessage) || lastMessage.t !== 'e2e') {
		return record;
	}

	if (!isEncryptedMessageContent(lastMessage)) {
		if (!('e2e' in lastMessage) || lastMessage.e2e !== 'done') {
			return record;
		}
		const { lastMessage: _decrypted, ...rest } = record;
		return rest as T;
	}

	const { _id, rid, ts, u, _updatedAt, tmid, content, attachments, e2e } = lastMessage as Partial<IMessage> & EncryptedMessageContent;
	// Server markers of removed files stay, so the removed files do not show again after a reload. After decryption, a
	// marker keeps only its type and a file id: the payload can put plaintext in any other field.
	const markers = attachments?.filter(isRemovedFileAttachment) ?? [];
	const removedFiles =
		e2e === 'done'
			? markers.flatMap(({ fileId }) => {
					if (fileId === undefined) return [{ type: 'removed-file' as const }];
					return FILE_ID.test(fileId) ? [{ type: 'removed-file' as const, fileId }] : [];
				})
			: markers;
	return {
		...record,
		lastMessage: {
			_id,
			rid,
			ts,
			u,
			_updatedAt,
			...(tmid && { tmid }),
			t: 'e2e',
			e2e: 'pending',
			content,
			...(removedFiles.length > 0 && { attachments: removedFiles }),
		},
	};
};

const hasDecryptedLastMessage = (record: unknown): boolean => {
	if (typeof record !== 'object' || record === null || !('lastMessage' in record)) {
		return false;
	}
	const { lastMessage } = record;
	return (
		typeof lastMessage === 'object' &&
		lastMessage !== null &&
		't' in lastMessage &&
		lastMessage.t === 'e2e' &&
		'e2e' in lastMessage &&
		lastMessage.e2e === 'done'
	);
};

localforage.config({ name: baseURI });

type CacheData = { version: number; token: unknown; records: unknown[]; updatedAt: Date | string };

export interface IWithManageableCache {
	clearCacheOnLogout(): void;
}

export abstract class CachedStore<T extends IRocketChatRecord, U = T> implements IWithManageableCache {
	private static readonly MAX_CACHE_TIME = 60 * 60 * 24 * 30;

	readonly store: UseBoundStore<StoreApi<IDocumentMapStore<T>>>;

	protected name: Name;

	protected eventType: StreamNames;

	// Bumped from 18 → 19 to invalidate caches populated before the DDPSDK
	// wire encoding was switched from JSON to EJSON. Entries written by the
	// JSON window stored dates as ISO strings instead of Date instances, so
	// fields like subscription.ls would fail `.getTime()` when read back.
	private readonly version = 19;

	private updatedAt = new Date(0);

	protected log: (...args: any[]) => void;

	private timer: ReturnType<typeof setTimeout>;

	readonly useReady = create(() => false);

	private readonly scrubbedCache: Promise<void>;

	// What the startup scrub read, so the first load does not read the disk again. Dropped when the cache changes.
	private startupCache: { data: CacheData | null } | undefined;

	constructor({ name, eventType, store }: { name: Name; eventType: StreamNames; store: UseBoundStore<StoreApi<IDocumentMapStore<T>>> }) {
		this.name = name;
		this.eventType = eventType;
		this.store = store;

		this.log = [getConfig(`debugCachedCollection-${this.name}`), getConfig('debugCachedCollection'), getConfig('debug')].includes('true')
			? console.log.bind(console, `%cCachedCollection ${this.name}`, `color: navy; font-weight: bold;`)
			: () => undefined;

		CachedStoresManager.register(this);

		this.scrubbedCache = this.scrubPersistedCache();
	}

	// Older clients wrote decrypted last messages and drafts of encrypted rooms to the cache.
	// Rewrite such a cache in place when the store starts, also with no login, and keep the rest of it.
	private async scrubPersistedCache() {
		try {
			const data = await localforage.getItem<CacheData>(this.name);
			if (!data || !Array.isArray(data.records)) {
				this.startupCache = { data };
				return;
			}

			if (!data.records.some((record) => hasDecryptedLastMessage(record) || hasEncryptedRoomDraft(record))) {
				this.startupCache = { data };
				return;
			}

			const scrubbed = { ...data, records: data.records.map(toCacheRecord) };
			await localforage.setItem(this.name, scrubbed);
			this.startupCache = { data: scrubbed };
			this.log('scrubbed decrypted messages from the cache');
		} catch (error) {
			console.error(`CachedCollection ${this.name}: could not scrub the cache`, error);
		}
	}

	protected get eventName(): `${Name}-changed` | `${string}/${Name}-changed` {
		if (this.eventType === 'notify-user') {
			return `${getUserId()}/${this.name}-changed`;
		}
		return `${this.name}-changed`;
	}

	protected abstract getToken(): unknown;

	// Bumped by clearCache: a load, a sync or a write that began before it must not apply or save its result.
	private generation = 0;

	private async loadFromCache() {
		const { generation } = this;
		await this.scrubbedCache;
		const { startupCache } = this;
		this.startupCache = undefined;
		const data = startupCache ? startupCache.data : await localforage.getItem<CacheData>(this.name);

		if (!data || generation !== this.generation) {
			return false;
		}

		if (data.version < this.version || data.token !== this.getToken()) {
			return false;
		}

		if (!Array.isArray(data.records) || data.records.length === 0) {
			return false;
		}

		// updatedAt may be a Date or a string depending on the used localForage backend
		if (!(data.updatedAt instanceof Date)) {
			data.updatedAt = new Date(data.updatedAt);
		}

		if (Date.now() - data.updatedAt.getTime() >= 1000 * CachedStore.MAX_CACHE_TIME) {
			return false;
		}

		this.log(`${data.records.length} records loaded from cache`);

		const deserializedRecords = data.records
			.map((record) => this.deserializeFromCache(record))
			.filter((record): record is T => Boolean(record));

		const updatedAt = Math.max(...deserializedRecords.filter(hasUpdatedAt).map((record) => record?._updatedAt.getTime() ?? 0));

		if (updatedAt > this.updatedAt.getTime()) {
			this.updatedAt = new Date(updatedAt);
		}

		const records = deserializedRecords.filter(hasId);
		this.store.getState().replaceAll(records);
		this.handleLoadedFromServer(records);

		this.updatedAt = data.updatedAt || this.updatedAt;

		return true;
	}

	protected deserializeFromCache(record: unknown): T | undefined {
		if (typeof record !== 'object' || record === null) {
			return undefined;
		}

		return {
			...(record as unknown as T),
			...(hasUnserializedUpdatedAt(record) && {
				_updatedAt: new Date(record._updatedAt),
			}),
		};
	}

	private async callLoad() {
		// TODO: workaround for bad function overload
		const data = await sdk.call(`${this.name}/get`);
		return data as unknown as U[];
	}

	private async callSync(updatedSince: Date) {
		// TODO: workaround for bad function overload
		const data = await sdk.call(`${this.name}/get`, updatedSince);
		return data as unknown as { update: U[]; remove: U[] };
	}

	private async loadFromServer() {
		const startTime = new Date();
		const lastTime = this.updatedAt;
		const { generation } = this;
		const data = await this.callLoad();
		if (generation !== this.generation) {
			return false;
		}
		this.log(`${data.length} records loaded from server`);

		const newRecords = data.map((record) => {
			const mapped = this.mapRecord(record);

			if (hasUpdatedAt(mapped) && mapped._updatedAt > this.updatedAt) {
				this.updatedAt = mapped._updatedAt;
			}

			return mapped;
		});

		this.store.getState().replaceAll(newRecords);
		this.handleLoadedFromServer(newRecords);

		this.updatedAt = this.updatedAt === lastTime ? startTime : this.updatedAt;
		return true;
	}

	protected mapRecord(record: U): T {
		return record as unknown as T;
	}

	protected handleLoadedFromServer(_records: T[]): void {
		// This method can be overridden to handle records after they are loaded from the server
	}

	protected handleSyncEvent(_action: 'removed' | 'changed', _record: T): void {
		// This method can be overridden to handle sync events
	}

	// Fetches the drafts that the cache left out of these records, and gives each one to restoreDraft.
	protected async restoreOmittedDrafts(_records: T[]): Promise<void> {
		// This method can be overridden by stores whose records carry drafts
	}

	// Puts a fetched draft back on a record that the server has not replaced since the cache load.
	protected restoreDraft(_id: T['_id'], drafts: Partial<T>): void {
		const current = this.store.getState().get(_id);
		if (!current || !hasOmittedDraft(current)) {
			return;
		}
		const { [DRAFT_OMITTED]: _mark, ...record } = current as T & { [DRAFT_OMITTED]?: true };
		this.store.getState().store({ ...record, ...drafts } as T);
	}

	private async loadFromServerAndPopulate() {
		if (await this.loadFromServer()) {
			await this.save();
		}
	}

	private saving: Promise<void> = Promise.resolve();

	private save = withDebouncing({ wait: 1000 })(() => {
		const write = this.writeCache();
		this.saving = write.catch(() => undefined);
		return write;
	});

	scheduleSave() {
		// The debounced save returns nothing until it first fires.
		void Promise.resolve(this.save()).catch(console.error);
	}

	private async writeCache() {
		const { generation } = this;
		await this.scrubbedCache;
		if (generation !== this.generation) {
			return;
		}
		this.startupCache = undefined;
		this.log('saving cache');
		await localforage.setItem(this.name, {
			updatedAt: this.updatedAt,
			version: this.version,
			token: this.getToken(),
			records: Array.from(this.store.getState().records.values(), toCacheRecord),
		});
		this.log('saving cache (done)');
	}

	abstract clearCacheOnLogout(): void;

	protected async clearCache() {
		this.log('clearing cache');
		this.generation++;
		this.restoringDrafts = undefined;
		clearTimeout(this.restoreRetryTimer);
		this.restoreRetries = 0;
		this.listenerUnsubscriber?.();
		clearTimeout(this.timer);
		// Old records must not survive logout through a pending save or an unfinished cache write.
		this.store.getState().replaceAll([]);
		this.save.cancel();
		await this.scrubbedCache;
		this.startupCache = undefined;
		await this.saving;
		await localforage.removeItem(this.name);
	}

	protected setupListener() {
		return sdk.stream(this.eventType, [this.eventName], (async (action: 'removed' | 'changed', record: U) => {
			this.log('record received', action, record);
			await this.handleRecordEvent(action, record);
		}) as (...args: unknown[]) => void);
	}

	protected async handleRecordEvent(action: 'removed' | 'changed', record: U) {
		const newRecord = this.mapRecord(record);

		if (action === 'removed') {
			this.store.getState().delete(newRecord._id);
		} else {
			this.store.getState().store(newRecord);
		}

		await this.save();
	}

	private trySync(delay = 10) {
		clearTimeout(this.timer);
		// Wait for an empty queue to load data again and sync
		this.timer = setTimeout(async () => {
			const { generation } = this;
			if (!(await this.sync())) {
				return this.trySync(delay);
			}
			if (generation === this.generation) {
				// A restore that failed or ran past its cap is tried again.
				this.restoreRetries = 0;
				void this.restoreOmitted();
				await this.save();
			}
		}, delay);
	}

	protected async sync() {
		if (!this.updatedAt || this.updatedAt.getTime() === 0 || hasPendingMethods()) {
			return false;
		}

		const startTime = new Date();
		const lastTime = this.updatedAt;

		this.log(`syncing from ${this.updatedAt.toString()}`);

		const { generation } = this;
		const data = await this.callSync(this.updatedAt);
		if (generation !== this.generation) {
			return true;
		}
		const changes = [];

		if (data.update && data.update.length > 0) {
			this.log(`${data.update.length} records updated in sync`);
			for (const record of data.update) {
				const newRecord = this.mapRecord(record);

				const actionTime = hasUpdatedAt(newRecord) ? newRecord._updatedAt : startTime;
				changes.push({
					action: () => {
						this.store.getState().store(newRecord);
						if (actionTime > this.updatedAt) {
							this.updatedAt = actionTime;
						}
						this.handleSyncEvent('changed', newRecord);
					},
					timestamp: actionTime.getTime(),
				});
			}
		}

		if (data.remove && data.remove.length > 0) {
			this.log(`${data.remove.length} records removed in sync`);
			for (const record of data.remove) {
				const newRecord = this.mapRecord(record);

				if (!hasDeletedAt(newRecord)) {
					continue;
				}

				const actionTime = newRecord._deletedAt;
				changes.push({
					action: () => {
						// A removal can carry only `_id` and `_deletedAt`: the stored record gives the listener the rest.
						const removed = this.store.getState().get(newRecord._id) ?? newRecord;
						this.store.getState().delete(newRecord._id);
						if (actionTime > this.updatedAt) {
							this.updatedAt = actionTime;
						}
						this.handleSyncEvent('removed', removed);
					},
					timestamp: actionTime.getTime(),
				});
			}
		}

		changes
			.sort((a, b) => a.timestamp - b.timestamp)
			.forEach((c) => {
				c.action();
			});

		this.updatedAt = this.updatedAt === lastTime ? startTime : this.updatedAt;

		return true;
	}

	private listenerUnsubscriber: (() => void) | undefined;

	private async performInitialization() {
		const { generation } = this;
		const loadedFromCache = await this.loadFromCache();

		// A logout ended this session: the next init starts from nothing.
		if (generation !== this.generation) {
			return;
		}

		if (!loadedFromCache) {
			await this.loadFromServerAndPopulate();
		} else {
			this.trySync();
		}

		if (generation !== this.generation) {
			return;
		}

		this.reconnectionUnsubscribe?.();
		const sdk = getDdpSdk();
		let wentOffline = sdk.connection.status !== 'connected';
		this.reconnectionUnsubscribe = sdk.connection.on('connection', () => {
			if (sdk.connection.status !== 'connected') {
				wentOffline = true;
				return;
			}
			if (wentOffline) {
				wentOffline = false;
				this.trySync();
			}
		});

		// An earlier init of a session that ended can still own a listener.
		this.listenerUnsubscriber?.();
		const subscription = this.setupListener();
		this.listenerUnsubscriber = () => {
			subscription.stop();
			this.listenerUnsubscriber = undefined;
		};

		// Ready waits for the drafts, so the first screen already shows them.
		// The listener is already attached: a stream update replaces the record and restoreDraft then skips it.
		const restoring = this.restoreOmitted();
		if (restoring) {
			// A stalled request must not keep the app from starting: the drafts then arrive when it ends.
			let timer: ReturnType<typeof setTimeout> | undefined;
			const capped = new Promise<void>((resolve) => {
				timer = setTimeout(resolve, RESTORE_DRAFTS_CAP);
			});
			await Promise.race([restoring, capped]);
			clearTimeout(timer);
		}
	}

	private restoringDrafts: Promise<void> | undefined;

	private restoreRetries = 0;

	private restoreRetryTimer: ReturnType<typeof setTimeout> | undefined;

	// One request at a time: the sync that follows a cache load must not repeat the restore that the init still waits for.
	private restoreOmitted() {
		if (this.restoringDrafts) {
			return this.restoringDrafts;
		}
		const omitted = Array.from(this.store.getState().records.values()).filter(hasOmittedDraft);
		if (omitted.length === 0) {
			return undefined;
		}
		const { generation } = this;
		const restoring: Promise<void> = this.restoreOmittedDrafts(omitted)
			.catch(console.error)
			.finally(() => {
				if (this.restoringDrafts === restoring) {
					this.restoringDrafts = undefined;
				}
				this.scheduleRestoreRetry(generation);
			});
		this.restoringDrafts = restoring;
		return restoring;
	}

	// A failure that leaves the socket up triggers no sync, so the restore backs off and retries a few times.
	private scheduleRestoreRetry(generation: number) {
		if (generation !== this.generation) {
			return;
		}
		clearTimeout(this.restoreRetryTimer);
		if (!Array.from(this.store.getState().records.values()).some(hasOmittedDraft)) {
			return;
		}
		const delay = RESTORE_RETRY_DELAYS[this.restoreRetries++];
		if (delay === undefined) {
			return;
		}
		this.restoreRetryTimer = setTimeout(() => {
			if (generation === this.generation) {
				void this.restoreOmitted();
			}
		}, delay);
	}

	private initializationPromise: Promise<void> | undefined;

	private initializationGeneration = 0;

	init() {
		if (this.initializationPromise && this.initializationGeneration === this.generation) {
			return this.initializationPromise;
		}

		this.initializationGeneration = this.generation;
		const initialization: Promise<void> = this.performInitialization()
			.catch(console.error)
			.finally(() => {
				if (this.initializationPromise === initialization) {
					this.initializationPromise = undefined;
					this.setReady(true);
				}
			});
		this.initializationPromise = initialization;

		return initialization;
	}

	async release() {
		const generation = this.initializationGeneration;
		if (this.initializationPromise) {
			await this.initializationPromise;
		}

		// A newer session started while the old init finished: its listener and ready state are not ours to release.
		if (this.initializationGeneration !== generation) {
			return;
		}

		this.listenerUnsubscriber?.();
		this.setReady(false);
	}

	private reconnectionUnsubscribe: (() => void) | undefined;

	setReady(ready: boolean) {
		this.useReady.setState(ready);
	}
}

export class PublicCachedStore<T extends IRocketChatRecord, U = T> extends CachedStore<T, U> {
	protected override getToken() {
		return undefined;
	}

	override clearCacheOnLogout() {
		// do nothing
	}
}

export class PrivateCachedStore<T extends IRocketChatRecord, U = T> extends CachedStore<T, U> {
	protected override getToken() {
		return getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	}

	override clearCacheOnLogout() {
		void this.clearCache();
	}

	listen() {
		if (process.env.NODE_ENV === 'test') {
			return;
		}

		onLoggedIn(() => {
			void this.init();
		});

		getDdpSdk().account.onLogout(() => {
			this.release();
		});
	}
}
