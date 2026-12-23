import { DDPSDK } from '@rocket.chat/ddp-client';
import EJSON from 'ejson';

import {
	clearLocalSession,
	isLoggingIn,
	onEmailVerificationLink,
	onPageLoadLogin,
	resumeOnReconnect,
	resumeStoredSession,
	subscribeLoggingIn,
} from '../../meteor/accounts';
import { useUserIdStore } from '../user';
import { createMeteorBackedStorage } from './meteorBackedSdk';
import { STORAGE_KEYS, getStoredItem } from './storage';

const stripTrailingSlash = (value: string): string => (value.endsWith('/') ? value.slice(0, -1) : value);

// Connects back to wherever the page was loaded from, not to Site_Url.
const computeDdpUrl = (): string => stripTrailingSlash(document.baseURI.replace(/^http/, 'ws'));

let instance: DDPSDK | undefined;
let connectPromise: Promise<unknown> | undefined;

const startConnect = (sdk: DDPSDK): Promise<unknown> => {
	// Only share an in-flight attempt; a settled promise from an earlier connection would turn a manual reconnect into a no-op.
	if (connectPromise && sdk.connection.status === 'connecting') return connectPromise;
	connectPromise = sdk.connection.connect().catch((err) => {
		console.warn('[ddpSdk] connect failed', err);
		// Allow a retry on the next call.
		connectPromise = undefined;
	});
	return connectPromise;
};

export const getDdpSdk = (): DDPSDK => {
	if (!instance) {
		// Meteor semantics: lost calls are resent after a reconnection, and the accounts module decides what a refused
		// token means for the session.
		instance = DDPSDK.create(computeDdpUrl(), {
			encode: EJSON.stringify,
			decode: EJSON.parse,
			inFlightMethods: 'resend',
			logoutOnRefusedResume: false,
		});
		// TODO: This is a temporary fix to ensure Accounts/Meteor and Update Session On Window Close work together.
		try {
			instance.storage = createMeteorBackedStorage();
		} catch (error) {
			// DDPSDK.create may return a sealed/frozen instance under strict mode; failing
			// to attach the storage hook must not abort SDK bootstrap.
			console.warn('[ddpSdk] failed to attach storage hook to SDK instance', error);
		}
		void startConnect(instance);
	}
	return instance;
};

export const readStoredLoginToken = (): string | null => getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);

let inflightLogin: Promise<void> | undefined;
let restoring: Promise<{ id: string; token: string; tokenExpires?: Date }> | undefined;

export const ensureConnectedAndAuthenticated = async (): Promise<void> => {
	const sdk = getDdpSdk();

	if (
		sdk.connection.status === 'idle' ||
		sdk.connection.status === 'closed' ||
		sdk.connection.status === 'disconnected' ||
		sdk.connection.status === 'failed'
	) {
		void startConnect(sdk);
	}
	try {
		await sdk.connection.whenConnected();
	} catch {
		// Closed before it connected (a logout tearing the connection down): nothing to authenticate.
		return;
	}

	while (restoring) {
		const current = restoring;
		await current.catch(() => undefined);
		if (restoring === undefined || current === restoring) return;
	}
	const token = readStoredLoginToken();
	if (!token || sdk.account.user?.token === token) {
		return;
	}

	if (inflightLogin) {
		await inflightLogin;
		return;
	}

	// A login already in flight authenticates the socket; a second one would open a duplicate Presence connection.
	if (isLoggingIn()) {
		await new Promise<void>((resolve) => {
			const stop = subscribeLoggingIn(() => {
				if (isLoggingIn()) return;
				stop();
				resolve();
			});
		});
		return;
	}

	// The login goes through the accounts module so the app's user and the SDK account change together.
	inflightLogin = (async () => {
		try {
			await resumeStoredSession(token);
		} finally {
			inflightLogin = undefined;
		}
	})();

	try {
		await inflightLogin;
	} catch (error) {
		console.warn('[ddpSdk] login with the stored token failed', error);
	}
};

/** Drops the session on this client without telling the server, keeping a connection for the logged-out UI. */
export const clearStoredCredentials = (): void => clearLocalSession();

export const isAuthError = (error: unknown): boolean => {
	if (!error || typeof error !== 'object') return false;
	const e = error as { error?: unknown; reason?: unknown; status?: unknown; statusCode?: unknown };
	return (
		e.error === 401 ||
		e.error === 403 ||
		// REST-shaped failures (e.g. sdk.rest.get('/v1/me'), userData stream
		// `nosub`) surface the HTTP status instead of a DDP `error` code.
		e.status === 401 ||
		e.status === 403 ||
		e.statusCode === 401 ||
		e.statusCode === 403 ||
		e.reason === 'User not found' ||
		e.reason === 'Login token expired' ||
		e.reason === 'You are not allowed to use this token'
	);
};

// Keep the SDK and the RC login in sync without authenticating the same socket a second time.
export const adoptAccountFromMeteorLoginResult = (result: unknown): void => {
	if (!result || typeof result !== 'object') return;
	const r = result as { id?: unknown; token?: unknown; tokenExpires?: unknown };
	if (typeof r.id !== 'string' || typeof r.token !== 'string') return;
	getDdpSdk().account.setCredentials({ id: r.id, token: r.token, tokenExpires: r.tokenExpires as Date | { $date: number } | undefined });
};

declare global {
	interface Window {
		__rocketChatSdk?: DDPSDK;
	}
}

if (typeof window !== 'undefined') {
	const sdk = getDdpSdk();
	window.__rocketChatSdk = sdk;

	// Automatic DDP reconnect must obey the same expiry, retry and replacement rules as page-load resume.
	sdk.account.loginWithToken = () => {
		const attempt = resumeOnReconnect();
		restoring = attempt;
		return attempt.finally(() => {
			if (restoring === attempt) restoring = undefined;
		});
	};

	useUserIdStore.subscribe((uid) => {
		if (uid) void ensureConnectedAndAuthenticated();
	});

	// Account routes can start SDK initialization before their own event handlers are available.
	queueMicrotask(() => {
		onEmailVerificationLink((token) => sdk.account.emit('emailVerificationLink', token));
		onPageLoadLogin((loginAttempt) => sdk.account.emit('pageLoadLogin', loginAttempt));
	});
}
