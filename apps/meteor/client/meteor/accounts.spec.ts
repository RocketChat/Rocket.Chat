import type * as MatrixLoginModule from '@rocket.chat/e2ee-matrix/MatrixLogin';
import { waitFor } from '@testing-library/react';

import type * as StorageModule from '../lib/sdk/storage';
import type * as UserModule from '../lib/user';
import type * as AccountsModule from './accounts';

const mockLogin = jest.fn();
const mockRestLogin = jest.fn();
const mockClearMatrixLogin = jest.fn();
const mockAdopt = jest.fn();
const mockClose = jest.fn();
const mockRevoke = jest.fn();
let mockStatus = 'connected';

jest.mock('../lib/RestApiClient', () => ({
	APIClient: { post: (...args: unknown[]) => mockRestLogin(...args) },
}));

jest.mock('@rocket.chat/e2ee-matrix/MatrixStorage', () => ({ clearMatrixLogin: mockClearMatrixLogin }));

jest.mock('./revokeLoginToken', () => ({ revokeLoginToken: mockRevoke }));

jest.mock('../lib/sdk/ddpSdk', () => ({
	adoptAccountFromMeteorLoginResult: mockAdopt,
	getDdpSdk: () => ({
		connection: {
			get status() {
				return mockStatus;
			},
			connect: async () => undefined,
			close: mockClose,
		},
		client: { callAsyncWithOptions: mockLogin },
		account: { clearCredentials: jest.fn(), setCredentials: jest.fn() },
	}),
}));

const device = JSON.stringify(['@user:rc1', 'RC0123456789abcdef0123456789abcdef']);

const loadAccounts = (backend: 'local' | 'session' = 'local') => {
	let loaded!: {
		useUserIdStore: typeof UserModule.useUserIdStore;
		accounts: typeof AccountsModule;
		storage: typeof StorageModule;
		matrix: typeof MatrixLoginModule;
	};
	jest.isolateModules(() => {
		const storage = jest.requireActual<typeof StorageModule>('../lib/sdk/storage');
		storage.setStorageBackend(backend);
		const { useUserIdStore } = jest.requireActual<typeof UserModule>('../lib/user');
		const matrix = jest.requireActual<typeof MatrixLoginModule>('@rocket.chat/e2ee-matrix/MatrixLogin');
		loaded = { useUserIdStore, accounts: jest.requireActual<typeof AccountsModule>('./accounts'), storage, matrix };
	});
	return loaded;
};

describe('page load resume', () => {
	beforeEach(() => {
		jest.resetAllMocks();
		jest.useFakeTimers();
		localStorage.setItem('Meteor.userId', 'user-id');
		localStorage.setItem('Meteor.loginToken', 'token');
		localStorage.setItem('rc-matrix:last-device', device);
	});

	afterEach(() => {
		jest.useRealTimers();
		localStorage.clear();
		sessionStorage.clear();
	});

	it('keeps the stored user when the resume fails for a reason other than the token', async () => {
		mockLogin.mockRejectedValue({ error: 'error-service-unavailable' });

		const { useUserIdStore, accounts } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);

		expect(mockLogin).toHaveBeenCalled();
		// Between two resume attempts no login is in progress, which is when a missing user would read as a logout.
		expect(accounts.isLoggingIn()).toBe(false);
		expect(useUserIdStore.getState()).toBe('user-id');
		expect(localStorage.getItem('Meteor.loginToken')).toBe('token');
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('locks an expired login offline and resumes the same device if the server extended its lifetime', async () => {
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toString());
		mockLogin
			.mockRejectedValueOnce({ error: 503 })
			.mockResolvedValue({ id: 'user-id', token: 'token', tokenExpires: new Date(Date.now() + 60_000) });
		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(localStorage.getItem('Meteor.loginToken')).toBe('token');
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
		await jest.advanceTimersByTimeAsync(1500);
		expect(useUserIdStore.getState()).toBe('user-id');
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('closes the old socket on expiry without a stored SAML user and ignores the late reply', async () => {
		localStorage.removeItem('Meteor.userId');
		localStorage.setItem('Meteor.loginTokenExpires', new Date(Date.now() + 500).toISOString());
		const pending = Promise.withResolvers<{ id: string; token: string }>();
		mockLogin.mockReturnValueOnce(pending.promise).mockRejectedValue({ error: 503 });
		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		await jest.advanceTimersByTimeAsync(501);
		pending.resolve({ id: 'user-id', token: 'token' });
		await jest.advanceTimersByTimeAsync(0);
		expect(mockClose).toHaveBeenCalled();
		expect(mockAdopt).not.toHaveBeenCalled();
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('uses the refreshed deadline if the server extended the same open login', async () => {
		const expiry = Date.now() + 1000;
		mockLogin
			.mockResolvedValueOnce({ id: 'user-id', token: 'token', tokenExpires: new Date(expiry) })
			.mockResolvedValueOnce({ id: 'user-id', token: 'token', tokenExpires: new Date(expiry + 60_000) });
		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		await jest.advanceTimersByTimeAsync(1001);
		expect(useUserIdStore.getState()).toBe('user-id');
		expect(localStorage.getItem('Meteor.loginTokenExpires')).toBe(new Date(expiry + 60_000).toISOString());
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('serializes competing token logins through the socket and stored account commit', async () => {
		localStorage.clear();
		const first = Promise.withResolvers<void>();
		let socketUser = '';
		mockLogin.mockImplementation(async (_method, _options, { resume }) => {
			if (resume === 'first') await first.promise;
			socketUser = resume;
			return { id: resume, token: resume };
		});
		const { accounts, useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		const one = accounts.loginWithToken('first');
		const two = accounts.loginWithToken('second');
		const outcomes = Promise.allSettled([one, two]);
		await jest.advanceTimersByTimeAsync(0);
		expect(mockLogin).toHaveBeenCalledTimes(1);
		first.resolve();
		await outcomes;
		expect(useUserIdStore.getState()).toBe('second');
		expect(localStorage.getItem('Meteor.loginToken')).toBe(socketUser);
		expect(socketUser).toBe('second');
	});

	it('ignores a delayed result that crosses its old deadline before the timer can run', async () => {
		const deadline = Date.now() + 2000;
		localStorage.setItem('Meteor.loginTokenExpires', new Date(deadline).toISOString());
		const pending = Promise.withResolvers<{ id: string; token: string }>();
		mockLogin.mockReturnValueOnce(pending.promise).mockRejectedValue({ error: 503 });
		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		jest.setSystemTime(deadline + 1);
		pending.resolve({ id: 'user-id', token: 'token' });
		await jest.advanceTimersByTimeAsync(0);
		expect(mockClose).toHaveBeenCalled();
		expect(mockAdopt).not.toHaveBeenCalled();
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('shares one DDP commit for concurrent attempts to resume a login', async () => {
		const pending = Promise.withResolvers<{ id: string; token: string }>();
		mockLogin.mockReturnValue(pending.promise);
		const { accounts } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		const retry = accounts.resumeStoredSession('token');
		pending.resolve({ id: 'user-id', token: 'token' });
		await retry;
		expect(mockLogin).toHaveBeenCalledTimes(1);
		expect(mockAdopt).toHaveBeenCalledTimes(1);
	});

	it('resumes the same device after a temporary error, then parks it at the server expiry without reloading', async () => {
		const expiry = Date.now() + 5000;
		mockLogin
			.mockRejectedValueOnce({ error: 503 })
			.mockResolvedValueOnce({ id: 'user-id', token: 'token', tokenExpires: { $date: expiry } })
			.mockRejectedValue({ error: 403, reason: 'Your session has expired' });
		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		await jest.advanceTimersByTimeAsync(2000);
		expect(mockAdopt).toHaveBeenCalled();
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
		expect(useUserIdStore.getState()).toBe('user-id');
		await jest.advanceTimersByTimeAsync(3000);
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
		expect(localStorage.getItem('Meteor.userId')).toBeNull();
		expect(localStorage.getItem('Meteor.loginTokenExpires')).toBeNull();
		expect(localStorage.getItem('rc-matrix:last-device')).toBe(device);
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('keeps an already expired DDP result locked until the server confirms the refusal', async () => {
		mockLogin
			.mockResolvedValueOnce({ id: 'user-id', token: 'token', tokenExpires: { $date: String(Date.now() - 1) } })
			.mockRejectedValueOnce({ error: 401 });
		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
		await jest.advanceTimersByTimeAsync(1500);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(localStorage.getItem('rc-matrix:last-device')).toBe(device);
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('keeps a parked device through user cleanup, reload, failed login and same-user login until the handshake completes', async () => {
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		mockLogin.mockRejectedValueOnce({ error: 401 }).mockResolvedValueOnce({ id: 'user-id', token: 'new' });
		const first = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		first.accounts.onPageLoadLogin((attempt) => expect(attempt.methodArguments).not.toContainEqual({ resume: 'token' }));
		expect(JSON.stringify(localStorage)).not.toContain('token');
		first.storage.clearUserStorage(localStorage);
		expect(localStorage.getItem('rc-matrix:last-device')).toBe(device);
		const { accounts, matrix, storage } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		expect(matrix.isMatrixLoginParked(device)).toBe(true);
		await expect(accounts.resumeOnReconnect()).rejects.toThrow('Session ended');
		mockRestLogin
			.mockRejectedValueOnce({ success: false, error: 'Unauthorized', message: 'Unauthorized' })
			.mockResolvedValueOnce({ data: { userId: 'user-id', authToken: 'new' } });
		const login = () => accounts.callLoginMethod({ user: { username: 'name' }, password: { digest: 'digest' } });
		await expect(login()).rejects.toMatchObject({ error: 401 });
		expect(matrix.isMatrixLoginParked(device)).toBe(true);
		await login();
		expect(localStorage.getItem('Meteor.loginToken')).toBe('new');
		expect(matrix.isMatrixLoginParked(device)).toBe(true);
		storage.setStorageBackend('session');
		expect(localStorage.getItem('rc-matrix:last-device')).toBeNull();
		expect(matrix.isMatrixLoginParked(device)).toBe(true);
		matrix.finishMatrixResume('other');
		expect(matrix.isMatrixLoginParked(device)).toBe(true);
		matrix.finishMatrixResume(device);
		expect(matrix.isMatrixLoginParked(device)).toBe(false);
		expect(sessionStorage.getItem('rc-matrix:last-device')).toBe(device);
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('retires the parked device before exposing a different account to login listeners', async () => {
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		mockLogin.mockRejectedValueOnce({ error: 401 }).mockResolvedValueOnce({ id: 'other', token: 'new' });
		const { accounts, useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
		const onLogin = jest.fn(() => localStorage.getItem('rc-matrix:last-device'));
		useUserIdStore.subscribe(onLogin);
		await accounts.loginWithToken('new');
		expect(onLogin).toHaveReturnedWith(null);
		expect(mockClearMatrixLogin).toHaveBeenCalledWith('@user:rc1', 'RC0123456789abcdef0123456789abcdef');
	});

	it('retires a still-parked device on explicit logout before the handshake completes', async () => {
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		mockLogin.mockRejectedValueOnce({ error: 401 }).mockResolvedValueOnce({ id: 'user-id', token: 'new' });
		const { accounts, matrix } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		await accounts.loginWithToken('new');
		expect(matrix.isMatrixLoginParked(device)).toBe(true);
		await accounts.logout();
		expect(localStorage.getItem('rc-matrix:last-device')).toBeNull();
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
	});

	it('follows a logout in another tab without retiring its parked device', async () => {
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		const pending = Promise.withResolvers<never>();
		mockLogin.mockReturnValueOnce(pending.promise).mockRejectedValueOnce({ error: 401 });
		const tab = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		pending.reject({ error: 401 });
		await jest.advanceTimersByTimeAsync(3000);
		expect(tab.matrix.isMatrixLoginParked(device)).toBe(true);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('retires a deactivated account even when the local session expired', async () => {
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		mockLogin.mockRejectedValueOnce({ error: 'error-user-is-not-activated' });
		loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		expect(localStorage.getItem('rc-matrix:last-device')).toBeNull();
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
	});

	it('never parks an expired device without an associated Rocket.Chat account', async () => {
		localStorage.removeItem('Meteor.userId');
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		mockLogin.mockRejectedValueOnce({ error: 401 });
		loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		expect(localStorage.getItem('rc-matrix:last-device')).toBeNull();
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
	});

	it('ignores a refusal that arrives after a newer token took over', async () => {
		const pending = Promise.withResolvers<never>();
		mockLogin.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ id: 'user-id', token: 'new' });
		const { accounts } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		const replacement = JSON.stringify(['@user:rc1', 'RC123456789abcdef0123456789abcdef0']);
		localStorage.setItem('Meteor.loginToken', 'new');
		localStorage.setItem('rc-matrix:last-device', replacement);
		pending.reject({ error: 401 });
		await jest.advanceTimersByTimeAsync(0);
		await accounts.resumeStoredSession('new');
		expect(localStorage.getItem('Meteor.loginToken')).toBe('new');
		expect(localStorage.getItem('rc-matrix:last-device')).toBe(replacement);
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('does not transfer the existing device when a resume returns a different account', async () => {
		mockLogin.mockResolvedValue({ id: 'other', token: 'token' });
		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		expect(mockAdopt).not.toHaveBeenCalled();
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
	});

	it('rejects a late successful resume after forced logout', async () => {
		const pending = Promise.withResolvers<{ id: string; token: string }>();
		mockLogin.mockReturnValue(pending.promise);
		const { accounts, useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		accounts.clearLocalSession();
		pending.resolve({ id: 'user-id', token: 'token' });
		await jest.advanceTimersByTimeAsync(0);
		expect(mockAdopt).not.toHaveBeenCalled();
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
	});

	it('does not adopt a late resume or clean the replacement device from another tab', async () => {
		const pending = Promise.withResolvers<{ id: string; token: string }>();
		mockLogin.mockReturnValueOnce(pending.promise).mockResolvedValue({ id: 'other', token: 'replacement' });
		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		localStorage.setItem('Meteor.loginToken', 'replacement');
		localStorage.setItem('Meteor.userId', 'other');
		localStorage.setItem('rc-matrix:last-device', JSON.stringify(['@other:rc1', 'RC123456789abcdef0123456789abcdef0']));
		pending.resolve({ id: 'user-id', token: 'token' });
		await jest.advanceTimersByTimeAsync(3000);
		expect(useUserIdStore.getState()).toBe('other');
		expect(localStorage.getItem('Meteor.loginToken')).toBe('replacement');
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it.each([
		{ user: { username: 'name' }, password: { digest: 'digest' } },
		{ saml: true, credentialToken: 'sso' },
	])('keeps the existing device until a new password or SSO login succeeds: %j', async (credentials) => {
		mockLogin.mockResolvedValueOnce({ id: 'user-id', token: 'token' }).mockResolvedValueOnce({ id: 'user-id', token: 'new' });
		mockRestLogin
			.mockRejectedValueOnce({ success: false, error: 'Unauthorized', message: 'Unauthorized' })
			.mockResolvedValueOnce({ data: { userId: 'user-id', authToken: 'new' } });
		const { accounts } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		const login = () => accounts.callLoginMethod(credentials);
		await expect(login()).rejects.toMatchObject({ error: 401 });
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
		await login();
		await jest.advanceTimersByTimeAsync(0);
		expect(localStorage.getItem('Meteor.loginToken')).toBe('new');
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
	});

	it('only ends an explicit token login if the refused token is the active one', async () => {
		mockLogin
			.mockResolvedValueOnce({ id: 'user-id', token: 'token' })
			.mockRejectedValue({ error: 403, reason: 'Your session has expired' });
		const { accounts } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		await expect(accounts.loginWithToken('other')).rejects.toMatchObject({ error: 403 });
		expect(localStorage.getItem('Meteor.loginToken')).toBe('token');
		await expect(accounts.loginWithToken('token')).rejects.toMatchObject({ error: 403 });
		await jest.advanceTimersByTimeAsync(0);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
	});

	it('honors explicit logout when another tab parks the expiring device before logout replies', async () => {
		const pending = Promise.withResolvers<void>();
		mockLogin.mockResolvedValueOnce({ id: 'user-id', token: 'token' }).mockReturnValueOnce(pending.promise);
		const { accounts, matrix } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		const logout = accounts.logout();
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		matrix.parkMatrixLogin();
		localStorage.removeItem('Meteor.loginToken');
		localStorage.removeItem('Meteor.userId');
		pending.resolve();
		await logout;
		expect(localStorage.getItem('rc-matrix:last-device')).toBeNull();
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
	});

	it('never resumes an explicit logout whose reply is lost across the local deadline', async () => {
		const pending = Promise.withResolvers<void>();
		const tokenExpires = new Date(Date.now() + 500);
		mockLogin
			.mockResolvedValueOnce({ id: 'user-id', token: 'token', tokenExpires })
			.mockReturnValueOnce(pending.promise)
			.mockResolvedValue({ id: 'user-id', token: 'token', tokenExpires: new Date(Date.now() + 60000) });
		mockClose.mockImplementationOnce(() => pending.reject(new Error('Connection lost')));
		const { accounts, useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		const logout = accounts.logout().catch(() => undefined);
		await jest.advanceTimersByTimeAsync(3500);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
		expect(useUserIdStore.getState()).toBeUndefined();
		expect(mockLogin.mock.calls.map(([method]) => method)).toEqual(['login', 'logout']);
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
		await logout;
	});

	it.each(['local', 'session'] as const)('clears native keys in %s storage on cold rejection but not while offline', async (backend) => {
		const keys = ['private_key', 'public_key', 'e2e.randomPassword'];
		for (const key of keys) localStorage.setItem(key, 'native');
		localStorage.setItem('Meteor.loginTokenExpires', new Date(0).toISOString());
		mockLogin.mockRejectedValueOnce({ error: 503 }).mockRejectedValueOnce({ error: 401 });
		const { useUserIdStore } = loadAccounts(backend);
		const storage = backend === 'local' ? localStorage : sessionStorage;
		await jest.advanceTimersByTimeAsync(0);
		expect(useUserIdStore.getState()).toBeUndefined();
		for (const key of keys) expect(storage.getItem(key)).toBe('native');
		await jest.advanceTimersByTimeAsync(1500);
		expect(storage.getItem('Meteor.loginToken')).toBeNull();
		for (const key of keys) expect(storage.getItem(key)).toBeNull();
		expect(storage.getItem('rc-matrix:last-device')).toBe(device);
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('does not let a delayed logout response drop a newer login', async () => {
		const pending = Promise.withResolvers<void>();
		mockLogin.mockResolvedValueOnce({ id: 'user-id', token: 'token' }).mockReturnValueOnce(pending.promise);
		const { accounts } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		const stopped = accounts.logout();
		localStorage.setItem('Meteor.loginToken', 'new');
		localStorage.setItem('rc-matrix:last-device', JSON.stringify(['@other:rc1', 'RC123456789abcdef0123456789abcdef0']));
		pending.resolve();
		await stopped;
		expect(localStorage.getItem('Meteor.loginToken')).toBe('new');
		expect(mockClearMatrixLogin).not.toHaveBeenCalled();
	});

	it('cleans an orphaned device when loading without a login', async () => {
		localStorage.removeItem('Meteor.loginToken');
		loadAccounts();
		await jest.advanceTimersByTimeAsync(0);
		expect(mockClearMatrixLogin).toHaveBeenCalledTimes(1);
		expect(mockLogin).not.toHaveBeenCalled();
	});

	it('logs out when the server refuses the stored token', async () => {
		mockLogin.mockRejectedValue({ error: 401, reason: "You've been logged out by the server. Please log in again." });

		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);

		expect(useUserIdStore.getState()).toBeUndefined();
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
		expect(mockClearMatrixLogin).toHaveBeenCalledWith('@user:rc1', 'RC0123456789abcdef0123456789abcdef');
	});
});

describe('logging in with credentials', () => {
	const credentials = { user: { username: 'alice' }, password: { digest: 'digest', algorithm: 'sha-256' } };

	beforeEach(() => {
		jest.clearAllMocks();
		localStorage.clear();
	});

	it('logs in over REST and resumes the socket with the token it gets', async () => {
		mockRestLogin.mockResolvedValue({ data: { userId: 'user-id', authToken: 'rest-token' } });
		mockLogin.mockResolvedValue({ id: 'user-id', token: 'rest-token' });
		const { useUserIdStore, accounts } = loadAccounts();

		await accounts.callLoginMethod(credentials);

		expect(mockRestLogin).toHaveBeenCalledWith('/v1/login', credentials);
		expect(mockLogin).toHaveBeenCalledWith('login', { wait: true, session: true }, { resume: 'rest-token' });
		expect(useUserIdStore.getState()).toBe('user-id');
	});

	it('rejects a refused login with the error the login form reads', async () => {
		mockRestLogin.mockRejectedValue({ success: false, status: 'error', error: 'Unauthorized', message: 'Unauthorized' });
		const { accounts } = loadAccounts();

		await expect(accounts.callLoginMethod(credentials)).rejects.toEqual({
			error: 401,
			reason: 'Unauthorized',
			details: undefined,
		});
		expect(mockLogin).not.toHaveBeenCalled();
	});

	it('keeps the code and details of a second-factor challenge', async () => {
		mockRestLogin.mockRejectedValue({ success: false, error: 'totp-required', message: 'TOTP Required', details: { method: 'totp' } });
		const { accounts } = loadAccounts();

		await expect(accounts.callLoginMethod(credentials)).rejects.toEqual({
			error: 'totp-required',
			reason: 'TOTP Required',
			details: { method: 'totp' },
		});
	});

	it('shows the error of a failure whose body has no message', async () => {
		mockRestLogin.mockRejectedValue({ success: false, error: 'Internal server error' });
		const { accounts } = loadAccounts();

		await expect(accounts.callLoginMethod(credentials)).rejects.toEqual({
			error: 'Internal server error',
			reason: 'Internal server error',
			details: undefined,
		});
	});

	it('rejects with a failure that never reached the server as it is', async () => {
		const error = new TypeError('Failed to fetch');
		mockRestLogin.mockRejectedValue(error);
		const { accounts } = loadAccounts();

		await expect(accounts.callLoginMethod(credentials)).rejects.toBe(error);
	});
});

describe('logout', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		localStorage.setItem('Meteor.userId', 'user-id');
		localStorage.setItem('Meteor.loginToken', 'token');
	});

	afterEach(() => {
		mockStatus = 'connected';
		localStorage.clear();
	});

	it('revokes the token over REST when the socket is down', async () => {
		mockStatus = 'failed';
		const { accounts } = loadAccounts();
		await accounts.logout();
		expect(mockRevoke).toHaveBeenCalledWith('user-id', 'token');
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
	});

	it('revokes the token over REST when the socket drops before the answer', async () => {
		const { accounts } = loadAccounts();
		mockLogin.mockRejectedValue(new Error('disconnected'));
		await expect(accounts.logout()).rejects.toThrow('disconnected');
		expect(mockRevoke).toHaveBeenCalledWith('user-id', 'token');
	});

	it('leaves a token the socket ended alone', async () => {
		mockLogin.mockResolvedValue({ id: 'user-id', token: 'token' });
		const { accounts, useUserIdStore } = loadAccounts();
		await waitFor(() => expect(useUserIdStore.getState()).toBe('user-id'));
		mockLogin.mockResolvedValue(undefined);
		await accounts.logout();
		expect(mockRevoke).not.toHaveBeenCalled();
	});

	it('revokes the token over REST when the socket has not resumed its login', async () => {
		mockLogin.mockImplementation((method) => (method === 'login' ? new Promise(() => undefined) : Promise.resolve()));
		const { accounts } = loadAccounts();
		await accounts.logout();
		expect(mockRevoke).toHaveBeenCalledWith('user-id', 'token');
	});
});
