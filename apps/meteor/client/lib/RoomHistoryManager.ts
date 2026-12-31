import type { IMessage, IRoom, ISubscription } from '@rocket.chat/core-typings';
import { Emitter } from '@rocket.chat/emitter';
import { Random } from '@rocket.chat/random';
import { differenceInMilliseconds } from 'date-fns/differenceInMilliseconds';
import { useCallback, useSyncExternalStore } from 'react';

import { Messages, Permissions, PublicSettings, Roles, Rooms, Subscriptions, Users } from '../stores';
import { getUserPreference } from './getUserPreference';
import { onClientMessageReceived } from './onClientMessageReceived';
import { sdk } from './SDKClient';
import { dispatchToastMessage } from './toast';
import { getUserId } from './user';
import { getConfig } from './utils/getConfig';
import { isForbiddenError } from './utils/isForbiddenError';
import { mapMessageFromApi } from './utils/mapMessageFromApi';

const canReadHistory = () => Boolean(getUserId()) || PublicSettings.state.get('Accounts_AllowAnonymousRead')?.value === true;

const PERMANENT_HISTORY_ERROR_CODES = new Set([
	'unauthorized',
	'error-unauthorized',
	'not-authorized',
	'not_authorized',
	'error-not-authorized',
	'error-not-allowed',
	'not-allowed',
	'no-permission',
	'error-not-authorized-federation',
	'forbidden',
	'error-forbidden',
	'error-invalid-room',
	'error-room-not-found',
	'Resource not found',
	'You must be logged in to do this.',
]);

const isPermanentHistoryError = (error: unknown): boolean => {
	if (isForbiddenError(error)) {
		return true;
	}

	if (typeof Response !== 'undefined' && error instanceof Response) {
		return error.status === 401 || error.status === 403 || error.status === 404;
	}

	if (typeof error !== 'object' || error === null || error instanceof Error) {
		return false;
	}

	const {
		error: code,
		errorType,
		message,
	} = error as {
		error?: unknown;
		errorType?: unknown;
		message?: unknown;
	};

	return (
		(typeof errorType === 'string' && PERMANENT_HISTORY_ERROR_CODES.has(errorType)) ||
		(typeof code === 'string' && PERMANENT_HISTORY_ERROR_CODES.has(code)) ||
		message === 'You must be logged in to do this.'
	);
};

const processMessage = async (msg: IMessage & { ignored?: boolean }, { subscription }: { subscription?: ISubscription }) => {
	const userId = msg.u?._id;

	if (subscription?.ignored?.includes(userId)) {
		msg.ignored = true;
	}

	if (msg.t === 'e2e') {
		msg.e2e = 'pending';
	}

	return (await onClientMessageReceived(msg)) || msg;
};

export const messagesBeingUpserted = new Set<IMessage['_id']>();

type UpsertOptions = {
	subscription?: ISubscription;
	shouldStore?: () => boolean;
};

export async function upsertMessage({
	msg,
	subscription,
	shouldStore = () => true,
}: UpsertOptions & { msg: IMessage & { ignored?: boolean } }) {
	messagesBeingUpserted.add(msg._id);
	try {
		const processedMsg = await processMessage(msg, { subscription });
		if (shouldStore()) {
			Messages.state.store(processedMsg);
		}
	} finally {
		messagesBeingUpserted.delete(msg._id);
	}
}

export async function upsertMessageBulk({
	msgs,
	subscription,
	shouldStore = () => true,
}: UpsertOptions & { msgs: (IMessage & { ignored?: boolean })[] }) {
	const processedMsgs = await Promise.all(msgs.map(async (msg) => processMessage(msg, { subscription })));
	if (shouldStore()) {
		Messages.state.storeMany(processedMsgs);
	}
}

const defaultLimit = parseInt(getConfig('roomListLimit') ?? '50') || 50;

export type RoomHistoryState = {
	hasMore: boolean;
	hasMoreNext: boolean;
	isLoading: boolean;
	unreadNotLoaded: number;
	firstUnread: IMessage | undefined;
	loaded: number | undefined;
	cursorPrevious?: string | null;
	cursorNext?: string | null;
};

const PERMANENT_FAILURE_COOLDOWN_MS = 30_000;

const stringifyField = (value: unknown): string =>
	typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ? String(value) : '';

const getErrorToastKey = (error: unknown): string => {
	if (error instanceof Error) {
		return `${error.name}:${error.message}`;
	}
	if (typeof Response !== 'undefined' && error instanceof Response) {
		return `http:${error.status}`;
	}
	if (typeof error === 'object' && error !== null) {
		const { error: code, errorType, message } = error as { error?: unknown; errorType?: unknown; message?: unknown };
		return `${stringifyField(errorType)}:${stringifyField(code)}:${stringifyField(message)}`;
	}
	return stringifyField(error);
};

type FailureAuthorizationScope = {
	uid: string | undefined;
	userRoles: string;
	subscriptionRoles: string | undefined;
	roomType: string | undefined;
	abacAttributes: string;
	abacEnabled: boolean;
	allowAnonymousRead: boolean;
	permissions: unknown;
	roles: unknown;
	failedAt: number;
};

const roomStateEvent = (rid: IRoom['_id']) => `state:${rid}` as const;

class RoomHistoryManagerClass extends Emitter {
	private lastRequest?: Date;

	private histories: Record<IRoom['_id'], RoomHistoryState> = {};

	// Bumped by `clear`/`close`. In-flight requests capture it at entry and discard their
	// response if it changed, so a page from a dead window can't touch the rebuilt one.
	private generations: Record<IRoom['_id'], number> = {};

	// Keyed by room ID and bound to the authorization state that hit a permanent refusal,
	// stopping repeated scroll requests while allowing bounded revalidation and invalidating on auth changes.
	private permanentFailures = new Map<IRoom['_id'], FailureAuthorizationScope>();

	// Deduplicates repeated error toasts for the same room, direction, cursor, and error until recovery or reset.
	private lastErrorToastKeys = new Map<IRoom['_id'], string>();

	private requestsList: string[] = [];

	private generation(rid: IRoom['_id']): number {
		return this.generations[rid] ?? 0;
	}

	private failureScope(rid: IRoom['_id']): FailureAuthorizationScope {
		const uid = getUserId();
		const userRoles = uid ? [...(Users.state.get(uid)?.roles ?? [])].sort().join(',') : '';
		const subscription = Subscriptions.state.find((record) => record.rid === rid);
		const subscriptionRoles = subscription ? [...(subscription.roles ?? [])].sort().join(',') : undefined;
		const room = Rooms.state.get(rid);

		return {
			uid,
			userRoles,
			subscriptionRoles,
			roomType: room?.t,
			abacAttributes: JSON.stringify(room?.abacAttributes ?? null),
			abacEnabled: PublicSettings.state.get('ABAC_Enabled')?.value === true,
			allowAnonymousRead: PublicSettings.state.get('Accounts_AllowAnonymousRead')?.value === true,
			permissions: Permissions.state.records,
			roles: Roles.state.records,
			failedAt: Date.now(),
		};
	}

	private isPermanentlyFailed(rid: IRoom['_id']): boolean {
		const failed = this.permanentFailures.get(rid);
		if (!failed) {
			return false;
		}

		if (Date.now() - failed.failedAt >= PERMANENT_FAILURE_COOLDOWN_MS) {
			this.permanentFailures.delete(rid);
			return false;
		}

		const current = this.failureScope(rid);
		return (
			failed.uid === current.uid &&
			failed.userRoles === current.userRoles &&
			failed.subscriptionRoles === current.subscriptionRoles &&
			failed.roomType === current.roomType &&
			failed.abacAttributes === current.abacAttributes &&
			failed.abacEnabled === current.abacEnabled &&
			failed.allowAnonymousRead === current.allowAnonymousRead &&
			failed.permissions === current.permissions &&
			failed.roles === current.roles
		);
	}

	private dispatchErrorToastOnce(
		rid: IRoom['_id'],
		direction: 'previous' | 'next',
		cursor: string | null | undefined,
		error: unknown,
	): void {
		const toastKey = `${direction}:${cursor ?? ''}:${getErrorToastKey(error)}`;
		if (this.lastErrorToastKeys.get(rid) === toastKey) {
			return;
		}

		this.lastErrorToastKeys.set(rid, toastKey);
		dispatchToastMessage({ type: 'error', message: error });
	}

	public getRoom(rid: IRoom['_id']): RoomHistoryState {
		if (!this.histories[rid]) {
			this.histories[rid] = {
				hasMore: true,
				hasMoreNext: false,
				isLoading: false,
				unreadNotLoaded: 0,
				firstUnread: undefined,
				loaded: undefined,
			};
		}

		return this.histories[rid];
	}

	public updateRoom(rid: IRoom['_id'], patch: Partial<RoomHistoryState>): void {
		const room = this.getRoom(rid);
		Object.assign(room, patch);
		this.emit(roomStateEvent(rid), room);
	}

	public subscribeToRoom(rid: IRoom['_id'], cb: (state: RoomHistoryState) => void): () => void {
		return this.on(roomStateEvent(rid), cb);
	}

	private async queue(): Promise<void> {
		return new Promise((resolve) => {
			const requestId = Random.id();
			const done = () => {
				this.lastRequest = new Date();
				resolve();
			};
			if (this.requestsList.length === 0) {
				return this.run(done);
			}
			this.requestsList.push(requestId);
			this.once(requestId, done);
		});
	}

	private run(fn: () => void) {
		const difference = this.lastRequest ? differenceInMilliseconds(new Date(), this.lastRequest) : Infinity;
		// Original cooldown was 500ms which forced ~330ms wait on the second getMore call when a
		// user opens a room. Pagination throughput here is bounded by the loadHistory server
		// method itself, so a smaller client-side spacing is enough to avoid hammering.
		const minSpacingMs = 100;
		if (difference > minSpacingMs) {
			return fn();
		}
		return setTimeout(fn, minSpacingMs - difference);
	}

	public isLoaded(rid: IRoom['_id']) {
		const room = this.getRoom(rid);
		return room.loaded !== undefined;
	}

	private unqueue() {
		const requestId = this.requestsList.pop();
		if (!requestId) {
			return;
		}
		this.run(() => this.emit(requestId));
	}

	public async getMore(rid: IRoom['_id'], { limit = defaultLimit }: { limit?: number } = {}): Promise<void> {
		const room = this.getRoom(rid);

		if (room.hasMore !== true || this.isPermanentlyFailed(rid) || !canReadHistory()) {
			return;
		}

		const generation = this.generation(rid);
		const scope = this.failureScope(rid);
		let queued = false;

		try {
			this.updateRoom(rid, { isLoading: true });

			await this.queue();
			queued = true;

			// A `clear` may have run while queued (jump to message, jump to recent): the window this
			// cursor belonged to is gone, and a rebuild may already have installed a different one.
			if (generation !== this.generation(rid) || this.isPermanentlyFailed(rid)) {
				return;
			}

			let ls = undefined;

			const subscription = Subscriptions.state.find((record) => record.rid === rid);
			if (subscription) {
				({ ls } = subscription);
			}

			const showThreadsInMainChannel = getUserPreference(getUserId(), 'showThreadsInMainChannel', false);

			const { cursorPrevious: previous } = room;

			const result = await sdk.rest.get('/v1/rooms.history', {
				roomId: rid,
				...(previous && { previous }),
				...(ls && { lastSeen: new Date(ls).toISOString() }),
				count: limit,
				showThreadMessages: showThreadsInMainChannel,
			});

			this.unqueue();
			queued = false;

			if (generation !== this.generation(rid)) {
				return;
			}

			this.permanentFailures.delete(rid);
			this.lastErrorToastKeys.delete(rid);

			const messages = result.messages.map((msg) => mapMessageFromApi(msg));
			this.updateRoom(rid, {
				unreadNotLoaded: result.unreadNotLoaded ?? 0,
				firstUnread: result.firstUnread && mapMessageFromApi(result.firstUnread),
				cursorPrevious: result.cursor.previous,
				hasMore: result.cursor.previous !== null,
			});

			await upsertMessageBulk({
				msgs: messages.filter((msg) => msg.t !== 'command'),
				subscription,
				shouldStore: () => generation === this.generation(rid),
			});

			if (generation !== this.generation(rid)) {
				return;
			}

			this.emit('loaded-messages');

			if (!room.loaded) {
				room.loaded = 0;
			}

			const visibleMessages = messages.filter((msg) => msg.t !== 'command' && (!msg.tmid || showThreadsInMainChannel || msg.tshow));

			room.loaded += visibleMessages.length;

			// `count` bounds raw messages, so a whole page can render as nothing and stall the scroll.
			if (room.hasMore && visibleMessages.length === 0) {
				return this.getMore(rid);
			}

			this.emit('loaded-messages');
		} catch (error) {
			if (generation !== this.generation(rid)) {
				return;
			}

			if (isPermanentHistoryError(error)) {
				this.permanentFailures.set(rid, { ...scope, failedAt: Date.now() });
			}

			this.dispatchErrorToastOnce(rid, 'previous', room.cursorPrevious, error);
		} finally {
			if (queued) {
				this.unqueue();
			}
			// When stale, `clear` already reset the flag and the rebuild owns it now.
			if (generation === this.generation(rid)) {
				this.updateRoom(rid, { isLoading: false });
			}
		}
	}

	public async getMoreNext(rid: IRoom['_id']) {
		const room = this.getRoom(rid);
		if (room.hasMoreNext !== true || this.isPermanentlyFailed(rid) || !canReadHistory()) {
			return;
		}

		const generation = this.generation(rid);
		const scope = this.failureScope(rid);
		let queued = false;

		try {
			this.updateRoom(rid, { isLoading: true });

			await this.queue();
			queued = true;

			// A `clear` may have run while queued (jump to message, jump to recent): the window this
			// cursor belonged to is gone, and a rebuild may already have installed a different one.
			if (generation !== this.generation(rid) || this.isPermanentlyFailed(rid)) {
				return;
			}

			const { cursorNext: next } = room;
			if (!next) {
				return;
			}

			const subscription = Subscriptions.state.find((record) => record.rid === rid);
			const showThreadsInMainChannel = getUserPreference(getUserId(), 'showThreadsInMainChannel', false);

			const result = await sdk.rest.get('/v1/rooms.history', {
				roomId: rid,
				next,
				count: defaultLimit,
				showThreadMessages: showThreadsInMainChannel,
			});

			// Covers a `clear` that landed while the request was on the wire.
			if (generation !== this.generation(rid)) {
				return;
			}

			this.permanentFailures.delete(rid);
			this.lastErrorToastKeys.delete(rid);

			const messages = result.messages.map((msg) => mapMessageFromApi(msg));

			await upsertMessageBulk({
				msgs: messages.filter((msg) => msg.t !== 'command'),
				subscription,
				shouldStore: () => generation === this.generation(rid),
			});

			if (generation !== this.generation(rid)) {
				return;
			}

			this.emit('loaded-messages');

			this.updateRoom(rid, {
				cursorNext: result.cursor.next,
				hasMoreNext: result.cursor.next !== null,
			});
			if (!room.loaded) {
				room.loaded = 0;
			}

			room.loaded += messages.length;
		} catch (error) {
			if (generation !== this.generation(rid)) {
				return;
			}

			if (isPermanentHistoryError(error)) {
				this.permanentFailures.set(rid, { ...scope, failedAt: Date.now() });
			}

			this.dispatchErrorToastOnce(rid, 'next', room.cursorNext, error);
		} finally {
			if (generation === this.generation(rid)) {
				this.updateRoom(rid, { isLoading: false });
			}
			if (queued) {
				this.unqueue();
			}
		}
	}

	public hasMore(rid: IRoom['_id']) {
		return this.getRoom(rid).hasMore;
	}

	public hasMoreNext(rid: IRoom['_id']) {
		return this.getRoom(rid).hasMoreNext;
	}

	public getMoreIfIsEmpty(rid: IRoom['_id']) {
		const room = this.getRoom(rid);

		if (room.loaded === undefined) {
			return this.getMore(rid);
		}
	}

	public isLoading(rid: IRoom['_id']) {
		return this.getRoom(rid).isLoading;
	}

	public close(rid: IRoom['_id']) {
		this.generations[rid] = this.generation(rid) + 1;
		this.permanentFailures.delete(rid);
		this.lastErrorToastKeys.delete(rid);
		Messages.state.remove((record) => record.rid === rid);
		delete this.histories[rid];
	}

	public clear(rid: IRoom['_id']) {
		this.generations[rid] = this.generation(rid) + 1;
		this.permanentFailures.delete(rid);
		this.lastErrorToastKeys.delete(rid);
		const room = this.getRoom(rid);
		Messages.state.remove((record) => record.rid === rid);
		room.loaded = undefined;
		this.updateRoom(rid, {
			isLoading: false,
			hasMore: true,
			hasMoreNext: false,
			cursorPrevious: undefined,
			cursorNext: undefined,
		});
		this.emit('room-cleared', rid);
	}

	public async getSurroundingMessages(message?: Pick<IMessage, '_id' | 'rid'> & { ts?: Date }) {
		return this.loadSurroundingMessages(message, true);
	}

	public async getSurroundingChannelMessages(message?: Pick<IMessage, '_id' | 'rid'> & { ts?: Date }) {
		return this.loadSurroundingMessages(message, getUserPreference(getUserId(), 'showThreadsInMainChannel', false));
	}

	private async loadSurroundingMessages(message: (Pick<IMessage, '_id' | 'rid'> & { ts?: Date }) | undefined, showThreadMessages: boolean) {
		if (!message?.rid || !canReadHistory()) {
			return;
		}

		const messageAlreadyLoaded = Messages.state.some((record) => record._id === message._id && record._hidden !== true);

		if (messageAlreadyLoaded) {
			return;
		}

		const room = this.getRoom(message.rid);
		this.updateRoom(message.rid, { isLoading: true });

		const subscription = Subscriptions.state.find((record) => record.rid === message.rid);

		let generation = this.generation(message.rid);

		try {
			const result = await sdk.rest.get('/v1/rooms.history', {
				roomId: message.rid,
				aroundId: message._id,
				count: defaultLimit,
				showThreadMessages,
			});

			// A `clear`/`close` that landed while the fetch was on the wire superseded this jump;
			// clearing here would wipe the newer window and rebuild a stale one over it.
			if (generation !== this.generation(message.rid)) {
				return;
			}

			// Rebuilds the window around the target, so the store does not grow monotonically here.
			this.clear(message.rid);

			// This rebuild owns the window created by its own `clear`; a later `clear`
			// (jump to recent, messagesImported) makes the rest of this flow stale.
			generation = this.generation(message.rid);

			// `clear` drops the cursors and clears `isLoading`, so restore the previous side before the
			// upsert yields: a `getMore` landing in that window has no cursor and would page from the
			// newest end instead.
			this.updateRoom(message.rid, {
				isLoading: true,
				cursorPrevious: result.cursor.previous,
				hasMore: result.cursor.previous !== null,
			});

			const messages = result.messages.map((msg) => mapMessageFromApi(msg));

			await upsertMessageBulk({
				msgs: messages.filter((msg) => msg.t !== 'command'),
				subscription,
				shouldStore: () => generation === this.generation(message.rid),
			});

			if (generation !== this.generation(message.rid)) {
				return;
			}

			// The next side only lands after the upsert: `hasMoreNext` arms jump-to-recent
			// (useHasNewMessages), which would clear the store while the upsert is still pending.
			this.updateRoom(message.rid, {
				cursorNext: result.cursor.next,
				hasMoreNext: result.cursor.next !== null,
			});

			this.emit('loaded-messages');

			if (!room.loaded) {
				room.loaded = 0;
			}
			room.loaded += messages.length;
		} catch (error) {
			if (generation !== this.generation(message.rid)) {
				return;
			}

			// The target may have been deleted since the link was created; no window to build then.
			if (!(error instanceof Response && error.status === 404)) {
				dispatchToastMessage({ type: 'error', message: error });
			}

			if (!this.isLoaded(message.rid)) {
				await this.getMore(message.rid);
			}
		} finally {
			if (generation === this.generation(message.rid)) {
				this.updateRoom(message.rid, { isLoading: false });
			}
		}
	}
}

export const RoomHistoryManager = new RoomHistoryManagerClass();

export const useRoomHistoryState = <T>(rid: IRoom['_id'], selector: (state: RoomHistoryState) => T): T =>
	useSyncExternalStore(
		useCallback((onStoreChange) => RoomHistoryManager.subscribeToRoom(rid, onStoreChange), [rid]),
		() => selector(RoomHistoryManager.getRoom(rid)),
	);
