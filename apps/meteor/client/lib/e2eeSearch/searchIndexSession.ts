import type { E2EESearchIndexEvent, E2EESearchUnavailableReason, ISearchIndexBackend } from '@rocket.chat/desktop-api';

/** Changes this label only with a new index schema: a new label makes every sealed index unreadable. */
const WRAP_KEY_LABEL = 'Rocket.Chat E2EE search index wrap key v1';

const textEncoder = new TextEncoder();

/**
 * Derives the 32-byte key that seals the local search index from the user's E2EE private key. The same key and user
 * always give the same bytes. The private key itself never leaves this function.
 */
export const deriveSearchIndexWrapKey = async (privateKey: CryptoKey, userId: string): Promise<Uint8Array> => {
	const { d } = await crypto.subtle.exportKey('jwk', privateKey);
	if (!d) {
		throw new Error('The E2EE private key has no private exponent');
	}

	const material = await crypto.subtle.importKey('raw', textEncoder.encode(d), 'HKDF', false, ['deriveBits']);
	const bits = await crypto.subtle.deriveBits(
		{
			name: 'HKDF',
			hash: 'SHA-256',
			salt: textEncoder.encode(WRAP_KEY_LABEL),
			info: textEncoder.encode(userId),
		},
		material,
		256,
	);

	return new Uint8Array(bits);
};

type E2EEStateChange = { prevState: string; nextState: string };

/** The part of the E2EE client that the search index session reads. */
export type SearchIndexSessionSource = {
	on(type: 'E2E_STATE_CHANGED', handler: (change: E2EEStateChange) => void): () => void;
	getUserId(): string | undefined;
	getPrivateKey(): CryptoKey | undefined;
};

type SearchIndexSessionOptions = {
	getBackend: () => ISearchIndexBackend | undefined;
	/** Whether the user turned the local search on. When not, the session does not open the index. The desktop app deletes it. */
	isAllowed?: () => boolean;
	onError?: (error: unknown) => void;
};

/**
 * `closed`: E2EE is not ready or the search is off. `failed`: the last open was refused or threw. `unavailable`: the
 * desktop app opened no index, because the OS keychain cannot protect it on this computer.
 */
export type SearchIndexStatus = 'closed' | 'opening' | 'open' | 'failed' | 'unavailable';

export type SearchIndexSession = {
	/** The backend after its `open` resolved for the current user, or `undefined` before that and after a logout. */
	getActiveBackend(): ISearchIndexBackend | undefined;
	getStatus(): SearchIndexStatus;
	/** Calls the listener each time `getStatus` changes. Returns the function that removes it. */
	subscribeToStatus(listener: () => void): () => void;
	/** Why the last open gave no index, while `getStatus` is `unavailable`. */
	getUnavailableReason(): E2EESearchUnavailableReason | undefined;
	/** Calls the listener each time `getActiveBackend` changes. Returns the function that removes it. */
	subscribe(listener: () => void): () => void;
	/** Reads `isAllowed` again: drops the open index when it went off, or opens the index when it came on. */
	recheck(): void;
	/** Resolves when the open or close that runs now (if any) has settled. */
	whenSettled(): Promise<void>;
	dispose(): void;
};

const readyStates = new Set(['READY', 'SAVE_PASSWORD']);

/** E2EE is off in these states. `stopClient` (logout) ends in `DISABLED`. Key loading in between keeps the index. */
const stoppedStates = new Set(['DISABLED', 'NOT_STARTED', 'ERROR']);

const backendMethods = [
	'open',
	'upsert',
	'remove',
	'removeRoom',
	'listRooms',
	'search',
	'getRoomState',
	'setRoomState',
	'stats',
	'wipe',
	'close',
] as const satisfies readonly (keyof ISearchIndexBackend)[];

/** The settings members, which the settings store calls on the backend itself. */
type SettingsMethod = 'getSettings' | 'onSettingsChange' | 'indexRoom' | 'setRoomNames' | 'openSettings';

/** A member of the backend that the session backend does not forward. */
type NotForwarded = Exclude<keyof ISearchIndexBackend, (typeof backendMethods)[number] | 'onIndexEvent' | SettingsMethod>;

type BackendCall = (...args: unknown[]) => Promise<unknown>;

/** The backend of one open of the index. After `revoke`, each call rejects, so work of an ended session reaches no index. */
const createSessionBackend = (backend: ISearchIndexBackend) => {
	let revoked = false;
	const forward =
		(call: BackendCall): BackendCall =>
		(...args) =>
			revoked ? Promise.reject(new Error('The E2EE search index session has ended')) : call.apply(backend, args);
	// A member that the backend gets and this handle does not forward fails the type check here, with its name.
	const handle: Partial<Record<(typeof backendMethods)[number], BackendCall>> & Record<NotForwarded, never> = {};
	for (const method of backendMethods) {
		const call = backend[method] as BackendCall | undefined;
		if (typeof call === 'function') handle[method] = forward(call);
	}
	const { onIndexEvent } = backend;
	return {
		backend: {
			...handle,
			...(typeof onIndexEvent === 'function' && {
				onIndexEvent: (listener: (event: E2EESearchIndexEvent) => void) =>
					onIndexEvent.call(backend, (event) => {
						if (!revoked) listener(event);
					}),
			}),
		} as unknown as ISearchIndexBackend,
		revoke: () => {
			revoked = true;
		},
	};
};

type ActiveIndex = ReturnType<typeof createSessionBackend> & { raw: ISearchIndexBackend };

/**
 * Opens the local search index for the logged-in user while E2EE is unlocked and the local search is on.
 * Work of an ended session never reaches the next index.
 */
export const createSearchIndexSession = (
	source: SearchIndexSessionSource,
	{ getBackend, isAllowed = () => true, onError = () => undefined }: SearchIndexSessionOptions,
): SearchIndexSession => {
	let generation = 0;
	let ready = false;
	let openedFor: string | undefined;
	let active: ActiveIndex | undefined;
	let status: SearchIndexStatus = 'closed';
	let unavailableReason: E2EESearchUnavailableReason | undefined;
	let pending: Promise<void> = Promise.resolve();
	const listeners = new Set<() => void>();

	const serialize = <T>(operation: () => Promise<T>): Promise<T> => {
		const run = pending.then(operation);
		pending = run.then(
			() => undefined,
			() => undefined,
		);
		return run;
	};

	const statusListeners = new Set<() => void>();

	const setStatus = (next: SearchIndexStatus, reason?: E2EESearchUnavailableReason) => {
		unavailableReason = reason;
		if (status === next) return;
		status = next;
		for (const listener of [...statusListeners]) listener();
	};

	const setActive = (next: ActiveIndex | undefined) => {
		if (active === next) return;
		active?.revoke();
		active = next;
		for (const listener of [...listeners]) listener();
	};

	const stop = () => {
		generation++;
		openedFor = undefined;
		setActive(undefined);
		setStatus('closed');
	};

	const close = async (backend: ISearchIndexBackend) => {
		try {
			await backend.close?.();
		} catch (error) {
			onError(error);
		}
	};

	const start = async (run: number) => {
		if (run !== generation) return;
		const userId = source.getUserId();
		const privateKey = source.getPrivateKey();
		if (!userId || !privateKey) return;
		if (openedFor === userId) return;
		if (!isAllowed()) return;

		const backend = getBackend();
		if (!backend) return;

		openedFor = userId;
		try {
			setStatus('opening');
			const wrapKey = await deriveSearchIndexWrapKey(privateKey, userId);
			if (run !== generation) return;

			const opened = await backend.open({ userId, wrapKey });
			if (run !== generation) {
				// The session stopped (logout) while the open ran: the index of that user does not stay open.
				if (!opened.locked && !opened.unavailable) await close(backend);
				return;
			}

			// The desktop app did not take the wrap key: no index is open, so the session does not use it.
			if (opened.locked) {
				openedFor = undefined;
				setStatus('failed');
				return;
			}

			// The OS keychain cannot protect the index: no index is open. The next open asks the desktop app again.
			if (opened.unavailable) {
				openedFor = undefined;
				setStatus('unavailable', opened.unavailable);
				return;
			}

			if (!isAllowed()) {
				// The local search went off while the open ran.
				openedFor = undefined;
				setStatus('closed');
				await close(backend);
				return;
			}

			setActive({ ...createSessionBackend(backend), raw: backend });
			setStatus('open');
		} catch (error) {
			if (run === generation) {
				openedFor = undefined;
				setStatus('failed');
			}
			onError(error);
		}
	};

	/** Another user logged in on the same page with no logout (`loginWithToken`), so the index is not of the current user. */
	const isOtherUser = () => openedFor !== undefined && source.getUserId() !== openedFor;

	const stopAndClose = () => {
		ready = false;
		const closing = active?.raw;
		stop();
		if (closing?.close) void serialize(() => close(closing));
	};

	const off = source.on('E2E_STATE_CHANGED', ({ nextState }) => {
		// The index of the previous user closes, like at a logout, before the index of the new user opens.
		if (isOtherUser()) stopAndClose();

		if (readyStates.has(nextState)) {
			ready = true;
			const run = generation;
			void serialize(() => start(run));
			return;
		}

		if (stoppedStates.has(nextState)) stopAndClose();
	});

	return {
		// From the user switch until the next E2EE state change, the index of the previous user is not used.
		getActiveBackend: () => (isOtherUser() ? undefined : active?.backend),
		getStatus: () => (isOtherUser() ? 'closed' : status),
		subscribeToStatus: (listener) => {
			statusListeners.add(listener);
			return () => {
				statusListeners.delete(listener);
			};
		},
		getUnavailableReason: () => (isOtherUser() ? undefined : unavailableReason),
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		recheck: () => {
			if (active) {
				// The desktop app already deleted and closed the index.
				if (!isAllowed()) stop();
				return;
			}

			// An open in flight reads `isAllowed` itself when it resolves.
			if (ready && !openedFor) {
				const run = generation;
				void serialize(() => start(run));
			}
		},
		whenSettled: () => pending,
		dispose: () => {
			off();
			stop();
		},
	};
};
