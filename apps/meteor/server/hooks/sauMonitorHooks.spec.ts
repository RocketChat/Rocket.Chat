import type { ILoginAttempt } from '@rocket.chat/accounts';
import { loginHooks } from '@rocket.chat/accounts';

import { deviceManagementEvents } from '../services/device-management/events';
import { sauEvents } from '../services/sauMonitor/events';

jest.mock(
	'@rocket.chat/accounts',
	() => ({
		getLoginOptions: jest.fn((login: ILoginAttempt) => (login.methodName === 'login' ? login.methodArguments[0] : undefined)),
		hashLoginToken: jest.fn((token: string) => `hashed:${token}`),
		loginHooks: {
			onLogin: jest.fn(),
			onLogout: jest.fn(),
		},
	}),
	{ virtual: true },
);

jest.mock(
	'meteor/meteor',
	() => ({
		Meteor: {
			onConnection: jest.fn(),
		},
	}),
	{ virtual: true },
);

jest.mock(
	'@rocket.chat/instance-status',
	() => ({
		InstanceStatus: {
			id: jest.fn(() => 'instance-1'),
		},
	}),
	{ virtual: true },
);

jest.mock(
	'@rocket.chat/tools',
	() => ({
		getHeader: jest.fn((headers: Record<string, unknown> | undefined, key: string) => {
			const value = headers?.[key];
			return typeof value === 'string' ? value : '';
		}),
	}),
	{ virtual: true },
);

jest.mock('../services/sauMonitor/events', () => ({
	sauEvents: {
		emit: jest.fn(),
	},
}));

jest.mock('../services/device-management/events', () => ({
	deviceManagementEvents: {
		emit: jest.fn(),
	},
}));

let onLoginHandler: (info: ILoginAttempt) => void;
let onLogoutHandler: (info: { user?: { _id: string }; connection?: { id: string } }) => void;

describe('sauMonitorHooks', () => {
	beforeAll(() => {
		require('./sauMonitorHooks');
		[[onLoginHandler]] = (loginHooks.onLogin as jest.Mock).mock.calls;
		[[onLogoutHandler]] = (loginHooks.onLogout as jest.Mock).mock.calls;
	});

	beforeEach(() => {
		(sauEvents.emit as jest.Mock).mockClear();
		(deviceManagementEvents.emit as jest.Mock).mockClear();
	});

	it('should not throw when methodArguments contains non-object values', () => {
		expect(() =>
			onLoginHandler({
				user: { _id: 'user-1' },
				methodName: 'login',
				methodArguments: ['verify-token', 123, null],
				connection: { id: 'conn-1', clientAddress: '127.0.0.1', httpHeaders: { 'user-agent': 'UA', host: 'localhost' } },
			} as unknown as ILoginAttempt),
		).not.toThrow();

		expect(sauEvents.emit).toHaveBeenCalledWith('sau.accounts.login', {
			userId: 'user-1',
			instanceId: 'instance-1',
			userAgent: 'UA',
			loginToken: '',
			connectionId: 'conn-1',
			clientAddress: '127.0.0.1',
			host: 'localhost',
		});
		expect(deviceManagementEvents.emit).toHaveBeenCalledWith('device-login', {
			userId: 'user-1',
			userAgent: 'UA',
			clientAddress: '127.0.0.1',
		});
	});

	it('should hash resume token when login options contain a string resume token', () => {
		onLoginHandler({
			user: { _id: 'user-1' },
			methodName: 'login',
			methodArguments: [{ resume: 'raw-token' }],
			connection: { id: 'conn-1', clientAddress: '127.0.0.1', httpHeaders: {} },
		} as unknown as ILoginAttempt);

		expect(sauEvents.emit).toHaveBeenCalledWith(
			'sau.accounts.login',
			expect.objectContaining({
				userId: 'user-1',
				loginToken: 'hashed:raw-token',
			}),
		);
		expect(deviceManagementEvents.emit).not.toHaveBeenCalled();
	});

	it('should not throw when connection metadata is missing on login or logout', () => {
		expect(() =>
			onLoginHandler({
				user: { _id: 'user-1' },
				methodName: 'verifyEmail',
				methodArguments: ['email-token'],
			} as unknown as ILoginAttempt),
		).not.toThrow();

		expect(sauEvents.emit).toHaveBeenCalledWith('sau.accounts.login', {
			userId: 'user-1',
			instanceId: 'instance-1',
			userAgent: '',
			loginToken: '',
			connectionId: '',
			clientAddress: '',
			host: '',
		});

		expect(() => onLogoutHandler({ user: { _id: 'user-1' } })).not.toThrow();
		expect(sauEvents.emit).toHaveBeenCalledWith('sau.accounts.logout', { userId: 'user-1', sessionId: '' });
	});

	it('should ignore login attempts without a user even if connection is undefined', () => {
		expect(() => onLoginHandler({ methodArguments: [] } as unknown as ILoginAttempt)).not.toThrow();
		expect(sauEvents.emit).not.toHaveBeenCalled();
		expect(deviceManagementEvents.emit).not.toHaveBeenCalled();
	});
});
