export type ServerInfo = {
	version: string;
};

export type Badge = '•' | number;

export type ThemeAppearance = 'dark' | 'light' | 'auto' | 'high-contrast' | undefined;

export type VideoChatWindowOptions = {
	providerName?: string | undefined;
};

export type OutlookEventsResponse = {
	status: 'success' | 'canceled';
};

export type CustomNotificationOptions = {
	type: 'voice' | 'text';
	id?: string;
	payload: {
		title: string;
		body: string;
		avatar?: string;
		silent?: boolean;
		requireInteraction?: boolean;
	};
};

export type DesktopUserStatus = 'online' | 'away' | 'busy' | 'offline';

export type DesktopUserPresence = {
	loggedIn: boolean;
	connection: 'connected' | 'connecting' | 'disconnected';
	status?: DesktopUserStatus;
	statusText?: string;
	statusExpiresAt?: string;
	availableStatuses: DesktopUserStatus[];
	customStatuses: DesktopCustomUserStatus[];
};

export type DesktopCustomUserStatus = {
	id: string;
	name: string;
	status: DesktopUserStatus;
};

export type DesktopUserStatusChangeRequest = {
	status: DesktopUserStatus;
	customStatusId?: string;
};

export type E2EESearchDocKind = 'text' | 'file' | 'attachment';

/** One decrypted message, attachment or file name of an end-to-end encrypted room, as the local search index stores it. */
export type E2EESearchDoc = {
	id: string;
	rid: string;
	tmid?: string;
	uid: string;
	username: string;
	ts: number;
	updatedAt: number;
	kind: E2EESearchDocKind;
	body: string;
};

export type E2EESearchQuery = {
	text: string;
	rid?: string;
	uid?: string;
	/** The author by username, without case: for a `from:` username that the client knows no user id for. */
	username?: string;
	from?: number;
	to?: number;
	order?: 'relevance' | 'recent';
	limit?: number;
};

export type E2EESearchHit = {
	id: string;
	rid: string;
	tmid?: string;
	/** The author, as the indexed document stores it. */
	uid: string;
	username: string;
	ts: number;
	/** HTML: the message text is escaped, and only `<mark>` tags are added. */
	snippet: string;
};

export type E2EESearchRecentCursor = { ts: number; id: string };

/** A newest-first query that starts after `cursor`, so hits that share a timestamp continue on the next page. */
export type E2EESearchRecentQuery = Omit<E2EESearchQuery, 'order'> & {
	cursor?: E2EESearchRecentCursor;
};

/** `nextCursor` is set only when the index has more hits after this page. */
export type E2EESearchRecentPage = {
	hits: E2EESearchHit[];
	nextCursor?: E2EESearchRecentCursor;
};

export type E2EESearchRoomState = {
	lastUpdate?: number;
	backfillCursor?: string;
	/** The messages that the backfill indexed up to `backfillCursor`, so the per-room message limit holds across restarts. */
	backfillCount?: number;
	backfillDone: boolean;
	/** Set when the backfill ended at the history depth or the message limit: every message sent since this time (epoch ms) is indexed. */
	limitedSince?: number;
	/** The limit that stopped the backfill, with its value then: a larger limit reads the room again. Set with `limitedSince`. */
	limitedBy?: { maxAgeMs: number } | { maxMessages: number };
};

/** `lost`: rows of the open index are gone. `changed`: the index changed outside this page. */
export type E2EESearchIndexEvent = { type: 'lost' } | { type: 'changed' };

export type E2EESearchStats = { docs: number; bytes: number; rooms: number };

/** Why the OS keychain cannot protect the key of the search index on this computer. */
export type E2EESearchUnavailableReason = 'no-encryption' | 'basic-text-backend' | 'keychain-timeout' | 'hard-coded-wrap';

export type E2EESearchOpenResult = {
	schemaVersion: number;
	/** The store that holds the open index on disk. */
	store?: 'file' | 'snapshot';
	/** Why the open index runs with limits. */
	limitedReason?: 'native-module-unavailable';
	/** The optional bridge features that this desktop version has, with their versions. */
	capabilities?: Readonly<Record<string, number>>;
	/** The desktop app opened no index, because it needs the wrap key. Each index call fails until an open with it. */
	locked?: true;
	/**
	 * The desktop app opened no index, wrote nothing and keeps nothing in memory, because the OS keychain cannot protect
	 * the index key. A later open can succeed.
	 */
	unavailable?: E2EESearchUnavailableReason;
};

export type E2EESearchScope = {
	userId: string;
	/** 32 bytes derived from the user's E2EE private key, never the private key itself. */
	wrapKey?: Uint8Array;
};

/** The user's local search settings for one server. The desktop app keeps them; the server never receives them. */
export type E2EESearchSettings = {
	/** The opt-in. While it is false, the web client does not open the index. */
	enabled: boolean;
	/** The encrypted rooms that the user chose to index. No other room is indexed. */
	rooms: string[];
	/** How far back the app indexes the old messages of a room. 0 indexes only new messages. */
	backfillMonths: number;
	/** The backfill of a room stops after this many messages. 0 sets no limit. */
	maxMessagesPerRoom: number;
	/** Messages per history request. */
	pageSize: number;
	/** The wait between two history requests. */
	pauseSeconds: number;
	/** The first wait after a rate limit or a server error. */
	backoffMinSeconds: number;
	/** The longest wait after rate limits or server errors. */
	backoffMaxSeconds: number;
};

/** An encrypted room of the user, or a chosen room whose encryption was turned off, so that the desktop settings can show its name. */
export type E2EESearchRoomInfo = { rid: string; name: string };

/** A local full-text index of decrypted end-to-end encrypted messages. The plaintext never leaves the user's device. */
export interface ISearchIndexBackend {
	open(scope: E2EESearchScope): Promise<E2EESearchOpenResult>;
	upsert(docs: E2EESearchDoc[]): Promise<void>;
	remove(ids: string[]): Promise<void>;
	removeRoom(rid: string): Promise<void>;
	/** The rooms that have rows in the index, sorted. */
	listRooms(): Promise<string[]>;
	search(query: E2EESearchQuery): Promise<E2EESearchHit[]>;
	/** Reads the newest hits one page after another. Desktop versions without it page only by time. */
	searchRecentPage?(query: E2EESearchRecentQuery): Promise<E2EESearchRecentPage>;
	getRoomState(rid: string): Promise<E2EESearchRoomState | undefined>;
	setRoomState(rid: string, state: E2EESearchRoomState): Promise<void>;
	/** The size of the open index. The web client does not call it. */
	stats?(): Promise<E2EESearchStats>;
	/** Deletes the open index. With a scope and no open index, deletes the index of that user. The web client does not call it. */
	wipe?(scope?: { userId: string }): Promise<void>;
	/** Closes the open index and keeps it on disk for the next login. Desktop versions without it close the index at logout. */
	close?(): Promise<void>;
	/** Calls the listener when the index changed outside this page or lost rows. Desktop versions without it send no event. */
	onIndexEvent?(listener: (event: E2EESearchIndexEvent) => void): () => void;
	/**
	 * Binds this page to the user and returns the user's settings for this server. It works while the index is closed or
	 * locked. Without it, the local search stays off.
	 */
	getSettings?(userId: string): Promise<E2EESearchSettings>;
	/**
	 * Calls the listener when the user changes the settings in the desktop app, after `getSettings` resolved. When
	 * `enabled` goes false, the desktop app has already deleted the index and closed it.
	 */
	onSettingsChange?(listener: (settings: E2EESearchSettings) => void): () => void;
	/** Adds the room to the indexed rooms of the bound user and returns the new settings. */
	indexRoom?(rid: string): Promise<E2EESearchSettings>;
	/** The user's encrypted rooms and chosen rooms, for the desktop settings. The desktop app keeps them in memory only. */
	setRoomNames?(rooms: E2EESearchRoomInfo[]): Promise<void>;
	/** Opens the local search settings of the desktop app. Rejects when the page has no user gesture: call it from a click handler. */
	openSettings?(): Promise<void>;
}

/**
 * The version of this contract the web client implements. A web client that announces version 1 pushes the server info,
 * URL resolver, title, favicon, user roles, badge, login state, unread alert preference, git commit hash and Outlook
 * credentials through the bridge itself, so the desktop app has no reason to read those from the web client's modules.
 * Version 1 does not cover presence.
 */
export type WebClientBridgeVersion = 1;

/** The `CustomEvent`s the web client fires on `window` for the desktop app. Renaming one breaks the apps in the field. */
export type DesktopWindowEvent =
	| 'startup'
	| 'unread-changed'
	| 'unread-changed-by-subscription'
	| 'status-changed'
	| 'Custom_Script_Logged_In'
	| 'Custom_Script_Logged_Out';

export interface IRocketChatDesktop {
	/** Announces which version of this contract the web client implements (see `WebClientBridgeVersion`). */
	setWebClientBridgeVersion?: (version: WebClientBridgeVersion) => void;
	/** Whether the user wants the unread indicator in the badge (the `unreadAlert` preference). */
	setUnreadAlertEnabled?: (enabled: boolean) => void;
	dispatchCustomNotification: (options: CustomNotificationOptions) => void;
	closeCustomNotification: (id: string) => void;
	onReady: (cb: (serverInfo: ServerInfo) => void) => void;
	setServerInfo: (serverInfo: ServerInfo) => void;
	setUrlResolver: (getAbsoluteUrl: (relativePath?: string) => string) => void;
	setBadge: (badge: Badge) => void;
	setFavicon: (faviconUrl: string) => void;
	setBackground: (imageUrl: string) => void;
	setSidebarCustomTheme: (customTheme: string) => void;
	setTitle: (title: string) => void;
	setUserLoggedIn: (userLoggedIn: boolean) => void;
	setUserRoles: (roles: string[]) => void;
	setUserPresenceDetection: (options: {
		isAutoAwayEnabled: boolean;
		idleThreshold: number | null;
		setUserOnline: (online: boolean) => void;
	}) => void;
	/** Asks the desktop app to report the current system idle state through `setUserPresenceDetection`'s `setUserOnline`, changed or not. Desktop 4.18 and newer. */
	reassertUserPresenceDetection?: () => void;
	setUserPresenceState?: (presence: DesktopUserPresence) => void;
	setUserStatusChangeHandler?: (handler: (request: DesktopUserStatusChangeRequest) => Promise<void>) => void;
	setUserThemeAppearance: (themeAppearance: ThemeAppearance) => void;
	createNotification: (
		options: NotificationOptions & {
			canReply?: boolean;
			title: string;
			onEvent: (eventDescriptor: { type: string; detail: unknown }) => void;
		},
	) => Promise<unknown>;
	destroyNotification: (id: unknown) => void;
	getInternalVideoChatWindowEnabled: () => boolean;
	openInternalVideoChatWindow: (url: string, options: VideoChatWindowOptions) => void;
	setGitCommitHash: (gitCommitHash: string) => void;
	writeTextToClipboard: (text: string) => void;
	getOutlookEvents: (date: Date) => Promise<OutlookEventsResponse>;
	setOutlookExchangeUrl: (url: string, userId: string) => void;
	hasOutlookCredentials: () => Promise<boolean>;
	clearOutlookCredentials: () => void;
	setUserToken: (token: string, userId: string) => void;
	openDocumentViewer: (url: string, format: string, options: any) => void;
	supportedDocumentViewerFormats?: () => string[];
	reloadServer: () => void;
	getE2ePdfPreviewSizeLimit: () => number;
	openInBrowser: (url: string) => void;
	/**
	 * Present only in the desktop app's video call window (4.18 and later), whose `RocketChatDesktop` carries this and
	 * nothing of the main window's but no-op setters.
	 */
	videoCall?: IVideoCallWindow;
	/** Present only in desktop versions that keep a local search index of end-to-end encrypted messages. */
	e2eeSearch?: ISearchIndexBackend;
}

/** What the desktop app's video call window offers the page loaded in it. */
export interface IVideoCallWindow {
	openInMainWindow: (path: string) => void;
	close: () => void;
	requestScreenSharing: () => Promise<string | null>;
	/** @deprecated Removed in desktop 4.18, and never used: it handed the user's session token to the provider's page. */
	getAuthCredentials?: () => Promise<{ userId: string; authToken: string; serverUrl: string } | null>;
}
