import type { useUserIdStore as UserIdStore } from '../lib/user';

const mockLogin = jest.fn();
const mockRestLogin = jest.fn();
const mockRevoke = jest.fn();
let mockStatus = 'connected';
const mockListeners = new Map<string, Set<() => void>>();
const mockEmit = (event: string) => mockListeners.get(event)?.forEach((listener) => listener());
const mockListen = (event: string, listener: () => void) => {
	mockListeners.set(event, (mockListeners.get(event) ?? new Set()).add(listener));
	return () => mockListeners.get(event)?.delete(listener);
};

jest.mock('../lib/RestApiClient', () => ({
	APIClient: { post: (...args: unknown[]) => mockRestLogin(...args) },
}));

jest.mock('./revokeLoginToken', () => ({ revokeLoginToken: (...args: unknown[]) => mockRevoke(...args) }));

jest.mock('../lib/sdk/ddpSdk', () => ({
	getDdpSdk: () => ({
		connection: {
			status: mockStatus,
			connect: async () => undefined,
			close: () => mockEmit('close'),
			on: mockListen,
			once: mockListen,
		},
		client: { callAsyncWithOptions: mockLogin },
		account: { clearCredentials: jest.fn(), setCredentials: jest.fn() },
	}),
	adoptAccountFromMeteorLoginResult: jest.fn(),
}));

const loadAccounts = (): { useUserIdStore: typeof UserIdStore; accounts: typeof import('./accounts') } => {
	let loaded!: { useUserIdStore: typeof UserIdStore; accounts: typeof import('./accounts') };
	jest.isolateModules(() => {
		const { useUserIdStore } = jest.requireActual<typeof import('../lib/user')>('../lib/user');
		loaded = { useUserIdStore, accounts: jest.requireActual<typeof import('./accounts')>('./accounts') };
	});
	return loaded;
};

describe('page load resume', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		jest.useFakeTimers();
		localStorage.setItem('Meteor.userId', 'user-id');
		localStorage.setItem('Meteor.loginToken', 'token');
	});

	afterEach(() => {
		jest.useRealTimers();
		localStorage.clear();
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
	});

	it('logs out when the server refuses the stored token', async () => {
		mockLogin.mockRejectedValue({ error: 401, reason: "You've been logged out by the server. Please log in again." });

		const { useUserIdStore } = loadAccounts();
		await jest.advanceTimersByTimeAsync(0);

		expect(useUserIdStore.getState()).toBeUndefined();
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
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
		expect(mockLogin).toHaveBeenCalledWith('login', { wait: true }, { resume: 'rest-token' });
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
		mockLogin.mockResolvedValue({ id: 'user-id', token: 'token' });
	});

	afterEach(() => {
		mockStatus = 'connected';
		jest.useRealTimers();
		localStorage.clear();
	});

	it('does not wait for a socket that is down', async () => {
		mockStatus = 'failed';
		const { accounts } = loadAccounts();
		await accounts.logout();
		expect(mockRevoke.mock.calls).toEqual([['user-id', 'token']]);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
	});

	it('drops a login that is waiting for the connection', async () => {
		mockStatus = 'connecting';
		mockLogin.mockResolvedValue({ id: 'user-id', token: 'token' });
		const { accounts } = loadAccounts();
		const resumed = accounts.resumeStoredSession('token').catch(() => 'failed');
		await accounts.logout();
		mockEmit('connected');

		expect(await resumed).toBe('failed');
		expect(mockLogin).not.toHaveBeenCalled();
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
	});

	it('does not wait for the answer of a socket that drops', async () => {
		const { accounts } = loadAccounts();
		mockLogin.mockReturnValue(new Promise(() => undefined));
		const loggedOut = accounts.logout();
		expect(localStorage.getItem('Meteor.loginToken')).toBe('token');
		mockEmit('disconnected');
		await loggedOut;
		expect(mockRevoke.mock.calls).toEqual([['user-id', 'token']]);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
	});

	it('does not wait for a socket that stopped answering', async () => {
		jest.useFakeTimers();
		const { accounts } = loadAccounts();
		mockLogin.mockReturnValue(new Promise(() => undefined));
		const loggedOut = accounts.logout();
		await jest.advanceTimersByTimeAsync(5000);
		await loggedOut;
		expect(mockRevoke.mock.calls).toEqual([['user-id', 'token']]);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
	});

	it('ends the session when the server fails the logout of the socket', async () => {
		const { accounts } = loadAccounts();
		mockLogin.mockRejectedValue(new Error('failed'));
		await expect(accounts.logout()).rejects.toThrow('failed');
		expect(mockRevoke.mock.calls).toEqual([['user-id', 'token']]);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
	});

	it('revokes the token even when the socket answers, which it does without a login too', async () => {
		const { accounts } = loadAccounts();
		await accounts.logout();
		expect(mockLogin).toHaveBeenCalledWith('logout', { wait: true });
		expect(mockRevoke.mock.calls).toEqual([['user-id', 'token']]);
		expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
	});
});
