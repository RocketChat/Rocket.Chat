import { DDPSDK } from '@rocket.chat/ddp-client';

import type * as AccountsModule from '../../meteor/accounts';
import type * as DdpSdkModule from './ddpSdk';

jest.mock('@rocket.chat/ddp-client', () => ({
	DDPSDK: {
		create: jest.fn(() => ({
			connection: {
				status: 'connected',
				session: 'socket',
				close: jest.fn(),
				connect: () => new Promise(() => undefined),
				whenConnected: () => Promise.resolve(),
			},
			client: { callAsyncWithOptions: jest.fn() },
			account: { loginWithToken: jest.fn(), emit: jest.fn(), clearCredentials: jest.fn(), setCredentials: jest.fn() },
		})),
	},
}));

const loadDdpSdk = (): typeof DdpSdkModule => {
	let module: typeof DdpSdkModule | undefined;
	jest.isolateModules(() => {
		module = jest.requireActual('./ddpSdk');
	});
	return module as typeof DdpSdkModule;
};

describe('ddpSdk', () => {
	afterEach(() => {
		document.head.querySelector('base')?.remove();
		delete (globalThis as { __meteor_runtime_config__?: unknown }).__meteor_runtime_config__;
	});

	it('bridges the initial login when an authentication route loads accounts before the SDK', async () => {
		jest.useFakeTimers();
		try {
			localStorage.setItem('Meteor.loginToken', 'resume');
			await jest.isolateModulesAsync(async () => {
				const accounts = jest.requireActual<typeof AccountsModule>('../../meteor/accounts');
				const initial = new Promise((resolve) => accounts.onPageLoadLogin(resolve));
				const sdk = jest.requireActual<typeof DdpSdkModule>('./ddpSdk').getDdpSdk();
				const call = jest.mocked(sdk.client.callAsyncWithOptions);
				call.mockResolvedValueOnce({ id: 'user-id', token: 'resume' });
				await jest.advanceTimersByTimeAsync(0);
				await initial;
				expect(call).toHaveBeenCalledTimes(1);
				expect(sdk.account.emit).toHaveBeenCalledWith('pageLoadLogin', expect.objectContaining({ allowed: true }));
			});
		} finally {
			localStorage.clear();
			jest.useRealTimers();
		}
	});

	it('should connect the websocket to the page origin instead of Site_Url', () => {
		Object.assign(globalThis, { __meteor_runtime_config__: { ROOT_URL: 'https://site-url.example/' } });
		const base = document.createElement('base');
		base.href = 'https://chat.example/workspace/';
		document.head.append(base);

		loadDdpSdk();

		expect(DDPSDK.create).toHaveBeenLastCalledWith('wss://chat.example/workspace', expect.anything());
	});

	it('holds protected subscriptions through a transient retry of the replacement login for the same user', async () => {
		jest.useFakeTimers();
		try {
			const { getDdpSdk, ensureConnectedAndAuthenticated } = loadDdpSdk();
			const sdk = getDdpSdk();
			await jest.advanceTimersByTimeAsync(0);
			sdk.account.uid = 'same';
			sdk.account.user = { id: 'same', token: 'old' };
			localStorage.setItem('Meteor.loginToken', 'replacement');
			localStorage.setItem('Meteor.userId', 'same');
			const call = jest.mocked(sdk.client.callAsyncWithOptions);
			call.mockRejectedValueOnce({ error: 503 }).mockResolvedValueOnce({ id: 'same', token: 'replacement' });
			const released = jest.fn();
			const restore = sdk.account.loginWithToken('old').then(released, released);
			const subscribe = jest.fn();
			const ready = ensureConnectedAndAuthenticated().then(subscribe);
			await jest.advanceTimersByTimeAsync(0);
			expect(released).not.toHaveBeenCalled();
			expect(subscribe).not.toHaveBeenCalled();
			await jest.advanceTimersByTimeAsync(1500);
			await Promise.all([restore, ready]);
			expect(subscribe).toHaveBeenCalledTimes(1);
			expect(released).toHaveBeenCalledWith(expect.objectContaining({ id: 'same', token: 'replacement' }));
			expect(call.mock.calls.map((args) => args[2])).toEqual([{ resume: 'replacement' }, { resume: 'replacement' }]);
		} finally {
			localStorage.clear();
			jest.useRealTimers();
		}
	});

	it('retries a transient automatic DDP resume but retires a refused token without a mounted room', async () => {
		jest.useFakeTimers();
		try {
			const sdk = loadDdpSdk().getDdpSdk();
			await jest.advanceTimersByTimeAsync(0);
			localStorage.setItem('Meteor.loginToken', 'reconnect');
			const call = jest.mocked(sdk.client.callAsyncWithOptions);
			call.mockRejectedValueOnce({ error: 503 }).mockRejectedValueOnce({ error: 403, reason: "You've been logged out by the server" });
			const retry = sdk.account.loginWithToken('reconnect').catch(() => undefined);
			await jest.advanceTimersByTimeAsync(0);
			expect(call).toHaveBeenCalledWith('login', expect.objectContaining({ wait: true }), { resume: 'reconnect' });
			expect(localStorage.getItem('Meteor.loginToken')).toBe('reconnect');
			await jest.advanceTimersByTimeAsync(1500);
			await retry;
			expect(localStorage.getItem('Meteor.loginToken')).toBeNull();
			expect(sdk.account.clearCredentials).toHaveBeenCalled();
		} finally {
			localStorage.clear();
			jest.useRealTimers();
		}
	});

	describe('isAuthError', () => {
		it.each([[{ status: 401 }], [{ status: 403 }], [{ statusCode: 401 }], [{ statusCode: 403 }]])(
			'should treat a REST failure with %j as a refused session',
			(error) => {
				expect(loadDdpSdk().isAuthError(error)).toBe(true);
			},
		);

		it.each([[{ status: 500 }], [{ statusCode: 404 }]])('should not treat a REST failure with %j as a refused session', (error) => {
			expect(loadDdpSdk().isAuthError(error)).toBe(false);
		});
	});
});
