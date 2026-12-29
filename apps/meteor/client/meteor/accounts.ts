// The login lifecycle on top of DDPSDK, with no accounts-base underneath.
import { isMatrixLoginParked, parkMatrixLogin, resumeMatrixCleanup, retireMatrixLogin } from '@rocket.chat/e2ee-matrix/MatrixLogin';
import { create } from 'zustand';

import '../lib/e2ee/matrixStorage';
import { REFUSED_LOGIN_STATUS, isLoginTokenRefused } from '../lib/isLoginTokenRefused';
import { APIClient } from '../lib/RestApiClient';
import { adoptAccountFromMeteorLoginResult, getDdpSdk } from '../lib/sdk/ddpSdk';
import { STORAGE_KEYS, getStoredItem, loginExpiration, removeStoredItem, setStoredItem } from '../lib/sdk/storage';
import { useUserIdStore } from '../lib/user';
import { isRefusal } from '../lib/utils/isRefusal';
import { revokeLoginToken } from './revokeLoginToken';

type LoginResult = { id: string; token: string; tokenExpires?: Date | { $date: number | string } };

type LoginWithFn = (...args: any[]) => void;

const loggingIn = create<boolean>(() => false);

let pendingLogins = 0;

let sessionGeneration = 0;
let loggingOutToken: string | null = null;
type Login = { id: string; token: string; tokenExpires?: Date };
let loginTail: Promise<void> | undefined;
let resume: { token: string; attempt: Promise<Login> } | undefined;
let reconnect: PromiseWithResolvers<Login> | undefined;
const sessionCall = { wait: true, session: true };
let expiryTimer: ReturnType<typeof setTimeout> | undefined;

let lastPolledLoginToken: string | null = null;

const MIN_RESUME_RETRY_DELAY = 1000;
const MAX_RESUME_RETRY_DELAY = 60_000;

let resumeRetryDelay = MIN_RESUME_RETRY_DELAY;

// Spreads the retries of clients that failed at the same moment, such as every client of a server being redeployed.
const withJitter = (delay: number): number => delay / 2 + Math.random() * (delay / 2);

let resumeRetryTimer: ReturnType<typeof setTimeout> | undefined;

const CONNECTION_TIMEOUT = 30_000;

// Every outcome settles the wait, so a connection that never comes back fails the login instead of holding it open.
const waitForConnection = async (): Promise<void> => {
	const { connection } = getDdpSdk();
	if (connection.status === 'connected') return;

	const cleanups: (() => void)[] = [];
	try {
		await new Promise<void>((resolve, reject) => {
			cleanups.push(connection.on('connected', () => resolve()));
			cleanups.push(connection.on('close', () => reject(new Error('The server connection was closed'))));

			const timer = setTimeout(() => reject(new Error('Timed out waiting for the server connection')), CONNECTION_TIMEOUT);
			cleanups.push(() => clearTimeout(timer));

			// A socket that already gave up would never connect again on its own.
			if (connection.status !== 'connecting' && connection.status !== 'reconnecting') {
				connection.connect().catch(reject);
			}
		});
	} finally {
		cleanups.forEach((cleanup) => cleanup());
	}
};

// Closing the socket invalidates every pending commit, even if SAML left us with no user ID.
const closeSessionSocket = (): void => {
	sessionGeneration++;
	loggingOutToken = null;
	loginTail = undefined;
	resume = undefined;
	reconnect?.reject(new Error('Login superseded'));
	reconnect = undefined;
	clearTimeout(resumeRetryTimer);
	clearTimeout(expiryTimer);
	getDdpSdk().connection.close();
	useUserIdStore.setState(undefined);
};

// Long-lived sessions exceed a browser timer's range. A local deadline requires server revalidation, not erasure.
const scheduleExpiry = (token: string): void => {
	clearTimeout(expiryTimer);
	const remaining = loginExpiration() - Date.now();
	if (!Number.isFinite(remaining)) return;
	expiryTimer = setTimeout(
		() => {
			if (getStoredItem(STORAGE_KEYS.LOGIN_TOKEN) !== token) return;
			if (loggingOutToken === token) {
				makeClientLoggedOut();
				return;
			}
			if (loginExpiration() > Date.now()) {
				scheduleExpiry(token);
				return;
			}
			closeSessionSocket();
			void resumeStoredSession(token).catch(() => undefined);
		},
		Math.min(remaining, 2_147_483_647),
	);
};

const retryResume = (token: string): void => {
	clearTimeout(resumeRetryTimer);
	resumeRetryTimer = setTimeout(() => {
		if (getStoredItem(STORAGE_KEYS.LOGIN_TOKEN) !== token) return;
		resumeRetryDelay = Math.min(resumeRetryDelay * 2, MAX_RESUME_RETRY_DELAY);
		void resumeStoredSession(token).catch(() => undefined);
	}, withJitter(resumeRetryDelay));
};

const retireUnlessParked = (userId = getStoredItem(STORAGE_KEYS.USER_ID)): void => {
	const device = getStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	if (!device || !isMatrixLoginParked(device, userId)) retireMatrixLogin(device);
};

const makeClientLoggedIn = (result: LoginResult) => {
	let { tokenExpires } = result;
	if (tokenExpires && !(tokenExpires instanceof Date)) {
		const { $date } = tokenExpires;
		tokenExpires = new Date(typeof $date === 'string' && /^\d+$/.test($date) ? Number($date) : $date);
	}
	const expiry = tokenExpires?.toISOString();

	const sameLogin = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN) === result.token;
	const previousUser = getStoredItem(STORAGE_KEYS.USER_ID);
	if (sameLogin && previousUser && previousUser !== result.id) {
		makeClientLoggedOut();
		throw new Error('Login account changed');
	}
	if (tokenExpires && tokenExpires.getTime() <= Date.now()) {
		if (sameLogin) setStoredItem(STORAGE_KEYS.LOGIN_TOKEN_EXPIRES, tokenExpires.toISOString());
		closeSessionSocket();
		const stored = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
		if (stored) retryResume(stored);
		throw new Error('Login expired');
	}
	if (!sameLogin || getStoredItem(STORAGE_KEYS.MATRIX_PARKED_LOGIN)) retireUnlessParked(result.id);
	setStoredItem(STORAGE_KEYS.USER_ID, result.id);
	if (expiry) {
		setStoredItem(STORAGE_KEYS.LOGIN_TOKEN_EXPIRES, expiry);
	} else {
		removeStoredItem(STORAGE_KEYS.LOGIN_TOKEN_EXPIRES);
	}
	setStoredItem(STORAGE_KEYS.LOGIN_TOKEN, result.token);
	scheduleExpiry(result.token);
	lastPolledLoginToken = result.token;
	clearTimeout(resumeRetryTimer);
	resumeRetryDelay = MIN_RESUME_RETRY_DELAY;

	// The app's user is set first so onLogin listeners already read it.
	useUserIdStore.setState(result.id);
	const login = { id: result.id, token: result.token, tokenExpires };
	adoptAccountFromMeteorLoginResult(login);
	reconnect?.resolve(login);
	reconnect = undefined;
	return login;
};

const makeClientLoggedOut = (reason: 'expiry' | 'follow' | 'retire' = 'retire'): void => {
	if (reason === 'expiry') parkMatrixLogin();
	else if (reason === 'follow' && !loggingOutToken) retireUnlessParked();
	else retireMatrixLogin();
	// A refused cold resume has no SDK user to emit a logout or stop native encryption.
	removeStoredItem(STORAGE_KEYS.E2EE_PRIVATE_KEY);
	removeStoredItem(STORAGE_KEYS.E2EE_PUBLIC_KEY);
	removeStoredItem(STORAGE_KEYS.E2EE_RANDOM_PASSWORD);
	removeStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	removeStoredItem(STORAGE_KEYS.USER_ID);
	removeStoredItem(STORAGE_KEYS.LOGIN_TOKEN_EXPIRES);
	lastPolledLoginToken = null;

	const sdk = getDdpSdk();
	sdk.account.clearCredentials();
	closeSessionSocket();

	// The logged-out UI still needs a connection.
	if (sdk.connection.status !== 'connected' && sdk.connection.status !== 'connecting') {
		void sdk.connection.connect().catch((error) => console.warn('[accounts] reconnect after logout failed', error));
	}
};

// The login form and the two-factor prompts read refused logins in the DDP error shape.
const toLoginError = (error: unknown): unknown => {
	if (!isRefusal(error)) {
		return error;
	}
	const { error: code, message, details } = error as { error?: unknown; message?: string; details?: unknown };
	return {
		error: code === 'Unauthorized' ? REFUSED_LOGIN_STATUS : code,
		reason: message ?? (typeof code === 'string' ? code : undefined),
		details,
	};
};

const logInOverRest = async (credentials: Record<string, unknown>): Promise<string> => {
	try {
		const { data } = await APIClient.post('/v1/login', credentials);
		return data.authToken;
	} catch (error) {
		throw toLoginError(error);
	}
};

type LoginCredentials = { resume?: string } & Record<string, unknown>;

// DDP commits on the server before it replies. Never let a second login change the socket under the first.
const performLogin = async (credentials: LoginCredentials, storedToken?: string) => {
	const generation = sessionGeneration;
	const prior = loginTail;
	const lock = Promise.withResolvers<void>();
	loginTail = lock.promise;
	pendingLogins++;
	loggingIn.setState(true);
	try {
		if (prior) await prior;
		const previous = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
		if (generation !== sessionGeneration || (storedToken && previous !== storedToken)) throw new Error('Login superseded');
		// ddp-streamer only accepts resume logins on the socket, so credentials log in over REST and the token they get
		// authenticates the socket.
		const resumeToken = credentials.resume ?? (await logInOverRest(credentials));

		if (getDdpSdk().connection.status !== 'connected') await waitForConnection();
		if (generation !== sessionGeneration || previous !== getStoredItem(STORAGE_KEYS.LOGIN_TOKEN)) throw new Error('Login superseded');
		const deadline = storedToken ? loginExpiration() : Infinity;
		const revalidating = deadline <= Date.now();
		const result = (await getDdpSdk().client.callAsyncWithOptions('login', sessionCall, { resume: resumeToken })) as LoginResult;
		if (generation !== sessionGeneration) throw new Error('Login superseded');
		if (previous !== getStoredItem(STORAGE_KEYS.LOGIN_TOKEN)) {
			closeSessionSocket();
			throw new Error('Login superseded');
		}
		if (storedToken && !revalidating && deadline <= Date.now() && loginExpiration() <= Date.now()) {
			closeSessionSocket();
			retryResume(storedToken);
			throw new Error('Login needs revalidation');
		}
		if (!result?.id || !result.token) {
			throw new Error('No result from call to login');
		}
		return makeClientLoggedIn(result);
	} finally {
		if (loginTail === lock.promise) loginTail = undefined;
		lock.resolve();
		pendingLogins--;
		loggingIn.setState(pendingLogins > 0);
	}
};

export const callLoginMethod = async (credentials: LoginCredentials): Promise<void> => {
	if (credentials.resume && credentials.resume === getStoredItem(STORAGE_KEYS.LOGIN_TOKEN)) {
		await resumeStoredSession(credentials.resume);
		return;
	}
	await performLogin(credentials);
};

export const loginWithToken = (token: string) => callLoginMethod({ resume: token });

/**
 * Logs in with a stored token. The session only ends when the server refuses the token; after any other failure the
 * token is kept and the login retried with a backoff. Rejects with the error of the attempt either way.
 */
const tryResume = async (token: string) => {
	if (loggingOutToken === token || getStoredItem(STORAGE_KEYS.LOGIN_TOKEN) !== token) throw new Error('Login superseded');
	const generation = sessionGeneration;
	clearTimeout(resumeRetryTimer);
	try {
		return await performLogin({ resume: token }, token);
	} catch (error) {
		// Another login or logout replaced the token while this one was in flight.
		if (sessionGeneration !== generation || getStoredItem(STORAGE_KEYS.LOGIN_TOKEN) !== token) {
			throw error;
		}

		if (isLoginTokenRefused(error)) {
			const { error: code } = error as { error?: unknown };
			const expired = loginExpiration() <= Date.now() && !(typeof code === 'string' && code.startsWith('error-'));
			makeClientLoggedOut(expired ? 'expiry' : 'retire');
			throw error;
		}

		console.warn('[accounts] keeping session after temporary login failure');
		retryResume(token);
		throw error;
	}
};

export const resumeStoredSession = (token: string): Promise<Login> => {
	if (resume?.token === token) return resume.attempt;
	const attempt = tryResume(token).finally(() => {
		if (resume?.attempt === attempt) resume = undefined;
	});
	resume = { token, attempt };
	return attempt;
};

// Keep DDPSDK's held methods and protected subscriptions pending across temporary failures.
export const resumeOnReconnect = (): Promise<Login> => {
	const token = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	if (!token || token === loggingOutToken) {
		makeClientLoggedOut(token ? 'retire' : 'follow');
		return Promise.reject(new Error('Session ended'));
	}
	reconnect?.reject(new Error('Socket replaced'));
	const pending = Promise.withResolvers<Login>();
	reconnect = pending;
	void resumeStoredSession(token).catch(() => undefined);
	return pending.promise;
};

/** Ends the session on this client only, keeping a connection for the logged-out UI. */
export const clearLocalSession = (): void => makeClientLoggedOut();

const loginWithMethods = new Map<string, LoginWithFn>();

export const registerLoginWithMethod = (name: `loginWith${string}`, method: LoginWithFn): void => {
	loginWithMethods.set(name, method);
};

export const getLoginWithMethod = (name: string): LoginWithFn | undefined => loginWithMethods.get(name);

export const logout = async (): Promise<void> => {
	const token = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	const userId = getStoredItem(STORAGE_KEYS.USER_ID);
	const device = getStoredItem(STORAGE_KEYS.MATRIX_DEVICE);
	const generation = ++sessionGeneration;
	let ended = false;
	loggingOutToken = token;
	clearTimeout(resumeRetryTimer);
	try {
		const sdk = getDdpSdk();
		if (sdk.connection.status === 'connected') {
			// A socket still resuming its login has nothing to log out, and the server accepts the call all the same.
			const loggedIn = !reconnect && !!useUserIdStore.getState();
			await sdk.client.callAsyncWithOptions('logout', sessionCall);
			ended = loggedIn;
		}
	} finally {
		if (!ended && userId && token) void revokeLoginToken(userId, token);
		if (generation === sessionGeneration) {
			loggingOutToken = null;
			const current = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
			if (token === current || (!current && device && isMatrixLoginParked(device))) makeClientLoggedOut();
		}
	}
};

export const subscribeLoggingIn = (cb: () => void): (() => void) => loggingIn.subscribe(cb);

export const isLoggingIn = (): boolean => loggingIn.getState();

// Email verification links arrive as `#/verify-email/<token>`, the format accounts-base parsed on page load.
const verifyEmailToken = window.location.hash.match(/^#\/verify-email\/(.*)$/)?.[1];
if (verifyEmailToken) {
	window.location.hash = '';
}

export const onEmailVerificationLink = (fn: (token: string) => void): void => {
	if (verifyEmailToken) {
		queueMicrotask(() => fn(verifyEmailToken));
	}
};

type PageLoadLoginAttempt = { type: 'resume'; allowed: boolean; error?: unknown; methodName: 'login'; methodArguments: unknown[] };

let pageLoadLoginAttempt: PageLoadLoginAttempt | undefined;
const pageLoadLoginCallbacks = new Set<(attempt: PageLoadLoginAttempt) => void>();

export const onPageLoadLogin = (fn: (loginAttempt: PageLoadLoginAttempt) => void): void => {
	if (pageLoadLoginAttempt) {
		fn(pageLoadLoginAttempt);
		return;
	}
	pageLoadLoginCallbacks.add(fn);
};

const settlePageLoadLogin = (attempt: PageLoadLoginAttempt): void => {
	pageLoadLoginAttempt = attempt;
	pageLoadLoginCallbacks.forEach((callback) => callback(attempt));
	pageLoadLoginCallbacks.clear();
};

resumeMatrixCleanup();
if (!getStoredItem(STORAGE_KEYS.LOGIN_TOKEN) || getStoredItem(STORAGE_KEYS.MATRIX_PARKED_LOGIN)) retireUnlessParked();

// Follows a session another tab logged in or out, as accounts-base's storage poller did.
lastPolledLoginToken = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
if (lastPolledLoginToken && loginExpiration() > Date.now()) scheduleExpiry(lastPolledLoginToken);
setInterval(() => {
	const token = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	if (token === lastPolledLoginToken || loggingIn.getState()) return;

	lastPolledLoginToken = token;
	if (!token) {
		makeClientLoggedOut('follow');
		return;
	}

	resumeStoredSession(token).catch(() => undefined);
}, 3000);

window.__rocketChatLoginWithToken = loginWithToken;

// Resumes the stored session once every module has loaded, as accounts-base did at package load.
queueMicrotask(() => {
	const token = getStoredItem(STORAGE_KEYS.LOGIN_TOKEN);
	if (!token) return;

	// The cached page-load event must outlive the attempt, not its credential.
	const methodArguments: unknown[] = [];
	resumeStoredSession(token).then(
		() => settlePageLoadLogin({ type: 'resume', allowed: true, methodName: 'login', methodArguments }),
		(error) => settlePageLoadLogin({ type: 'resume', allowed: false, error, methodName: 'login', methodArguments }),
	);
	// The stored user stays until the server refuses the token, as accounts-base did, so a failed resume does not look like a logout.
	if (loginExpiration() > Date.now()) useUserIdStore.setState(getStoredItem(STORAGE_KEYS.USER_ID) ?? undefined);
});
