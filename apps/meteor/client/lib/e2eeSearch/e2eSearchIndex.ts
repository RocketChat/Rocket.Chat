import type { IMessage } from '@rocket.chat/core-typings';

import { SubscriptionsCachedStore } from '../../cachedStores/SubscriptionsCachedStore';
import { Messages, Subscriptions } from '../../stores';
import { absoluteUrl } from '../absoluteUrl';
import { baseURI } from '../baseURI';
import { createLogger } from '../e2ee/logger';
import { e2e } from '../e2ee/rocketchat.e2e';
import { APIClient } from '../RestApiClient';
import { RoomManager } from '../RoomManager';
import { getDdpSdk } from '../sdk/ddpSdk';
import { sdk } from '../SDKClient';
import { getSearchIndexBackend } from './desktopSearchIndexBackend';
import { roomMessageDeletes } from './roomMessageDeletes';
import { applyDeleteMessageBulkToSearchIndex } from './searchIndexDeletes';
import { createSearchIndexDeleteStreams } from './searchIndexDeleteStreams';
import {
	backfillMonthsToMaxAgeMs,
	createSearchIndexRuntime,
	createSyncMessagesFetcher,
	searchIndexTuningFromPreferences,
	toSearchIndexRooms,
} from './searchIndexRuntime';
import { createSearchIndexSession } from './searchIndexSession';
import { createSearchIndexSettingsStore } from './searchIndexSettings';
import { createSearchIndexSyncTimeStore } from './searchIndexSyncTime';
import { createSearchIndexWriter } from './searchIndexWriter';
import { subscriptionRemovals } from './subscriptionRemovals';
import { isDecryptFailed } from './toSearchDoc';

const log = createLogger('E2E');

const getE2EUserId = () => {
	try {
		return e2e.getUserId();
	} catch {
		return undefined;
	}
};

/** The user's local search settings, which the desktop app keeps. */
export const e2eSearchIndexSettings = createSearchIndexSettingsStore({
	getBackend: getSearchIndexBackend,
	onError: (error) => log.span('searchIndexSettings').error('Error reading the local search settings', error),
});

/**
 * The local search index of decrypted E2EE messages, used only when the user turned it on in the desktop app. See
 * [the feature doc](../../../../../docs/features/e2ee-local-search.md).
 */
export const e2eSearchIndexSession = createSearchIndexSession(
	{
		on: (type, handler) => e2e.on(type, handler),
		getUserId: getE2EUserId,
		getPrivateKey: () => e2e.privateKey,
	},
	{
		getBackend: getSearchIndexBackend,
		isAllowed: () => e2eSearchIndexSettings.get()?.enabled === true,
		onError: (error) => log.span('searchIndexSession').error('Error opening the local search index', error),
	},
);

// The settings load at login, after a reload and when another user logs in on the same page. A logout ends the desktop
// app's binding of the page to the user, so the next login of the same user loads them again.
e2e.on('E2E_STATE_CHANGED', ({ nextState }: { nextState: string }) =>
	e2eSearchIndexSettings.load(nextState === 'DISABLED' ? undefined : getE2EUserId()),
);

/** The workspace of the local search index on this device. */
export const e2eSearchIndexNamespace = absoluteUrl('');

/** When the open search index opened: with a depth limit of 0, the live client indexes only the messages sent after it. */
let searchIndexOpenedAt: number | undefined;
e2eSearchIndexSession.subscribe(() => {
	searchIndexOpenedAt = e2eSearchIndexSession.getActiveBackend() ? Date.now() : undefined;
});

const getSearchIndexMaxAgeMs = () => backfillMonthsToMaxAgeMs(e2eSearchIndexSettings.get()?.backfillMonths);

let chosenRidsOf: ReturnType<typeof e2eSearchIndexSettings.get>;
let chosenRids: ReadonlySet<string> = new Set();

/** The rooms that the user chose to index: the index holds no other room. Built once for each settings change. */
const getChosenRids = (): ReadonlySet<string> => {
	const settings = e2eSearchIndexSettings.get();
	if (settings !== chosenRidsOf) {
		chosenRidsOf = settings;
		chosenRids = new Set(settings?.rooms);
	}
	return chosenRids;
};

/** Sends the decrypted messages to the local search index in batches, only while that index is open. */
export const e2eSearchIndexWriter = createSearchIndexWriter({
	getBackend: () => e2eSearchIndexSession.getActiveBackend(),
	onError: (error) => log.span('searchIndexWriter').error('Error indexing decrypted messages', error),
	onWarn: (message) => log.span('searchIndexWriter').warn(message),
	isRoomSubscribed: (rid) => getChosenRids().has(rid) && Subscriptions.state.find((record) => record.rid === rid) !== undefined,
	getMaxAgeMs: getSearchIndexMaxAgeMs,
	getOpenedAt: () => searchIndexOpenedAt,
	getMaxMessagesPerRoom: () => searchIndexTuningFromPreferences(e2eSearchIndexSettings.get() ?? {}).maxBackfillMessagesPerRoom,
});

roomMessageDeletes.on('deleteMessage', ({ _id, rid }) => {
	if (!getChosenRids().has(rid)) return;
	void e2eSearchIndexWriter.remove([_id]);
});

roomMessageDeletes.on('deleteMessageBulk', (event) => {
	if (!getChosenRids().has(event.rid)) return;
	void applyDeleteMessageBulkToSearchIndex(event, {
		writer: e2eSearchIndexWriter,
		findMessage: (id) => Messages.state.get(id),
	});
});

/** The chosen rooms that the user still has a subscription to. */
const getSubscribedChosenRids = (): Set<string> => {
	const chosen = getChosenRids();
	return new Set(Array.from(Subscriptions.state.records.values(), (sub) => sub.rid).filter((rid) => chosen.has(rid)));
};

/** The rooms whose open room stream already sends their deletes (`roomMessageDeletes`). */
const roomsWithLiveStream = new Set<string>();

const searchIndexDeleteStreams = createSearchIndexDeleteStreams({
	// The rooms past this get their deletes from their next catch-up.
	maxRooms: 50,
	subscribe: (rid, { onDelete, onDeleteBulk }) => {
		const streams = [
			sdk.stream('notify-room', [`${rid}/deleteMessage`], ({ _id }) => onDelete({ _id, rid })),
			sdk.stream('notify-room', [`${rid}/deleteMessageBulk`], (event) => onDeleteBulk(event)),
		];
		return () => streams.forEach((stream) => stream.stop());
	},
	onDelete: ({ _id }) => void e2eSearchIndexWriter.remove([_id]),
	// A room with no open stream has no current copy of its messages: a message that lost its files leaves the index until a sync.
	onDeleteBulk: (event) => void applyDeleteMessageBulkToSearchIndex(event, { writer: e2eSearchIndexWriter, findMessage: () => undefined }),
});

/** Follows the deletes of the indexed rooms with no open room stream, while the index is open. */
const syncSearchIndexDeleteStreams = () => {
	const chosen = e2eSearchIndexSession.getActiveBackend() ? getSubscribedChosenRids() : new Set<string>();
	// The most recently active rooms first: their messages are the likeliest to be deleted.
	const rids = Array.from(Subscriptions.state.records.values())
		.filter(({ rid }) => chosen.has(rid) && !roomsWithLiveStream.has(rid))
		.sort((a, b) => (b.lm?.getTime() ?? 0) - (a.lm?.getTime() ?? 0))
		.map(({ rid }) => rid);
	searchIndexDeleteStreams.sync(new Set(rids));
};

e2eSearchIndexSession.subscribe(syncSearchIndexDeleteStreams);

/** Indexes the history of the chosen encrypted rooms while the local search index is open. */
export const e2eSearchIndexRuntime = createSearchIndexRuntime({
	session: e2eSearchIndexSession,
	syncTime: createSearchIndexSyncTimeStore(e2eSearchIndexNamespace, getE2EUserId),
	writer: e2eSearchIndexWriter,
	syncMessages: createSyncMessagesFetcher({
		baseUrl: baseURI.replace(/\/$/, ''),
		getCredentials: () => APIClient.getCredentials(),
	}),
	// The index leaves quotes out, so the crawler follows no quoted message links.
	decryptMessage: (message) => e2e.decryptMessage(message, { quoteDepth: 0, source: 'history' }),
	hasRoomKey: async (rid) => !!(await e2e.getInstanceByRoomId(rid))?.hasSessionKey(),
	getRooms: () => {
		const chosen = getChosenRids();
		return toSearchIndexRooms(Subscriptions.state.records.values()).filter(({ rid }) => chosen.has(rid));
	},
	getSubscribedRids: () => getSubscribedChosenRids(),
	whenRoomsReady: () =>
		new Promise<void>((resolve) => {
			if (SubscriptionsCachedStore.useReady.getState()) return resolve();
			const unsubscribe = SubscriptionsCachedStore.useReady.subscribe((ready) => {
				if (!ready) return;
				unsubscribe();
				resolve();
			});
		}),
	getMaxAgeMs: getSearchIndexMaxAgeMs,
	getTuning: () => searchIndexTuningFromPreferences(e2eSearchIndexSettings.get() ?? {}),
	onError: (error) => log.span('searchIndexCrawler').error('Error indexing the history of encrypted rooms', error),
});

/** Adds the room to the rooms that this device indexes, and starts its backfill. Returns false when it was not added. */
export const startIndexingSearchRoom = async (rid: string): Promise<boolean> => {
	if (!(await e2eSearchIndexSettings.indexRoom(rid))) return false;
	e2eSearchIndexRuntime.requestRoomCatchUp(rid);
	return true;
};

e2eSearchIndexSettings.subscribe((previous) => {
	const next = e2eSearchIndexSettings.get();
	e2eSearchIndexSession.recheck();
	// A room removed in the desktop settings loses its rows. A logout or a user switch keeps the index of the user.
	if (previous && next) {
		for (const rid of previous.rooms) {
			if (!next.rooms.includes(rid)) void e2eSearchIndexRuntime.onRoomRemoved(rid);
		}
		const tuningKeys = [
			'backfillMonths',
			'maxMessagesPerRoom',
			'pageSize',
			'pauseSeconds',
			'backoffMinSeconds',
			'backoffMaxSeconds',
		] as const;
		if (tuningKeys.some((key) => previous[key] !== next[key])) e2eSearchIndexRuntime.restartScheduler();
	}
	e2eSearchIndexRuntime.onSettingsChanged();
});

/**
 * The user's encrypted rooms, so that the desktop settings show their names and offer them. A chosen room whose encryption
 * was turned off stays in the list: its index rows are still searched.
 */
const sendSearchIndexRoomNames = () => {
	// Every subscription change calls this: a client with no desktop index or no loaded settings builds no list.
	if (!getSearchIndexBackend() || !e2eSearchIndexSettings.get()) return;
	const chosen = getChosenRids();
	e2eSearchIndexSettings.setRoomNames(
		Array.from(Subscriptions.state.records.values())
			.filter((sub) => sub.encrypted === true || chosen.has(sub.rid))
			.map((sub) => ({ rid: sub.rid, name: sub.fname || sub.name }))
			.sort((a, b) => a.rid.localeCompare(b.rid)),
	);
};

// The rooms that the user left while this client was closed.
subscriptionRemovals.on('removed', ({ rid }) => {
	void e2eSearchIndexRuntime.onRoomRemoved(rid);
});

e2e.on('E2E_ROOM_READY', (rid: string) => {
	e2eSearchIndexRuntime.onRoomKeyReady(rid);
});

// New activity in a room asks for its catch-up.
Subscriptions.useStore.subscribe(() => {
	e2eSearchIndexRuntime.onRoomsChanged();
	sendSearchIndexRoomNames();
	syncSearchIndexDeleteStreams();
});
// The chosen rooms are part of the list.
e2eSearchIndexSettings.subscribe(() => {
	sendSearchIndexRoomNames();
	syncSearchIndexDeleteStreams();
});

// An edit or a delete does not move the room's activity, so opening a room catches it up.
RoomManager.on('opened', (rid) => {
	e2eSearchIndexRuntime.onRoomOpened(rid);
	roomsWithLiveStream.add(rid);
	syncSearchIndexDeleteStreams();
});
RoomManager.on('closed', (rid) => {
	e2eSearchIndexRuntime.onRoomClosed(rid);
	roomsWithLiveStream.delete(rid);
	syncSearchIndexDeleteStreams();
});

{
	const { connection } = getDdpSdk();
	let wentOffline = connection.status !== 'connected';
	connection.on('connection', () => {
		if (connection.status !== 'connected') {
			wentOffline = true;
			return;
		}
		if (!wentOffline) return;
		wentOffline = false;
		e2eSearchIndexRuntime.onReconnect();
	});
}

// A room that is not open has no message stream: its last message is how a new message reaches the index.
e2e.observeDecrypts((source) => {
	const indexDecrypted = e2eSearchIndexWriter.bindToOpenIndex({ depthChecked: source === 'history' });

	return (decrypted, encrypted) => {
		indexDecrypted(decrypted);
		// The room key is missing: the retry after E2E_ROOM_READY indexes the message, for a chosen room only.
		if (source !== 'lastMessage' && isDecryptFailed(decrypted) && getChosenRids().has(encrypted.rid)) {
			e2eSearchIndexRuntime.onDecryptFailed(encrypted);
		}
	};
});

// The old text of a deleted message leaves the search index.
e2e.on('MESSAGE_DELETED', (message: IMessage) => e2eSearchIndexWriter.index(message));
