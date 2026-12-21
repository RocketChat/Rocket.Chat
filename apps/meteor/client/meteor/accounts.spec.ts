import type { useUserIdStore as UserIdStore } from '../lib/user';

const mockLogin = jest.fn();
const mockRestLogin = jest.fn();

jest.mock('../lib/RestApiClient', () => ({
	APIClient: { post: (...args: unknown[]) => mockRestLogin(...args) },
}));

jest.mock('../lib/sdk/ddpSdk', () => ({
	getDdpSdk: () => ({
		connection: { status: 'connected' },
		client: { callAsyncWithOptions: mockLogin },
		account: { clearCredentials: jest.fn(), setCredentials: jest.fn() },
	}),
	adoptAccountFromMeteorLoginResult: jest.fn(),
}));

type LoadedModules = {
	useUserIdStore: typeof UserIdStore;
	accounts: typeof import('./accounts');
	RestClientError: typeof import('@rocket.chat/api-client').RestClientError;
};

const loadAccounts = (): LoadedModules => {
	let loaded!: LoadedModules;
	jest.isolateModules(() => {
		const { useUserIdStore } = jest.requireActual<typeof import('../lib/user')>('../lib/user');
		const { RestClientError } = jest.requireActual<typeof import('@rocket.chat/api-client')>('@rocket.chat/api-client');
		loaded = { useUserIdStore, accounts: jest.requireActual<typeof import('./accounts')>('./accounts'), RestClientError };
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
		const { accounts, RestClientError } = loadAccounts();
		mockRestLogin.mockRejectedValue(
			new RestClientError({ status: 401 } as Response, { success: false, status: 'error', error: 'Unauthorized', message: 'Unauthorized' }),
		);

		await expect(accounts.callLoginMethod(credentials)).rejects.toEqual({
			error: 401,
			reason: 'Unauthorized',
			details: undefined,
		});
		expect(mockLogin).not.toHaveBeenCalled();
	});

	it('keeps the code and details of a second-factor challenge', async () => {
		const { accounts, RestClientError } = loadAccounts();
		mockRestLogin.mockRejectedValue(
			new RestClientError({ status: 400 } as Response, {
				success: false,
				error: 'totp-required',
				message: 'TOTP Required',
				details: { method: 'totp' },
			}),
		);

		await expect(accounts.callLoginMethod(credentials)).rejects.toEqual({
			error: 'totp-required',
			reason: 'TOTP Required',
			details: { method: 'totp' },
		});
	});

	it('shows the error of a failure whose body has no message', async () => {
		const { accounts, RestClientError } = loadAccounts();
		mockRestLogin.mockRejectedValue(new RestClientError({ status: 500 } as Response, { success: false, error: 'Internal server error' }));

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
