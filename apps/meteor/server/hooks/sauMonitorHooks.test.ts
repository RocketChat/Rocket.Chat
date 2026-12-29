import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { ILoginAttempt } from '@rocket.chat/accounts';
import { expect } from 'chai';
import sinon from 'sinon';

const onLogin = sinon.stub();
const onLogout = sinon.stub();
const onConnection = sinon.stub();
const sauEmit = sinon.stub();
const deviceEmit = sinon.stub();

let onLoginHandler: (info: ILoginAttempt) => void;
let onLogoutHandler: (info: { user?: { _id: string }; connection?: { id: string } }) => void;

describe('sauMonitorHooks', () => {
	before(async () => {
		mock.module('@rocket.chat/accounts', {
			exports: {
				getLoginOptions: (login: ILoginAttempt) => (login.methodName === 'login' ? login.methodArguments[0] : undefined),
				hashLoginToken: (token: string) => `hashed:${token}`,
				loginHooks: {
					onLogin,
					onLogout,
				},
			},
		});
		mock.module(require.resolve('meteor/meteor'), {
			exports: {
				Meteor: {
					onConnection,
				},
			},
		});
		mock.module('@rocket.chat/instance-status', {
			exports: {
				InstanceStatus: {
					id: () => 'instance-1',
				},
			},
		});
		mock.module('@rocket.chat/tools', {
			exports: {
				getHeader: (headers: Record<string, unknown> | undefined, key: string) => {
					const value = headers?.[key];
					return typeof value === 'string' ? value : '';
				},
			},
		});
		mock.module('../services/sauMonitor/events', {
			exports: {
				sauEvents: {
					emit: sauEmit,
				},
			},
		});
		mock.module('../services/device-management/events', {
			exports: {
				deviceManagementEvents: {
					emit: deviceEmit,
				},
			},
		});

		await import('./sauMonitorHooks');
		[[onLoginHandler]] = onLogin.args;
		[[onLogoutHandler]] = onLogout.args;
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sauEmit.reset();
		deviceEmit.reset();
	});

	it('should not throw when methodArguments contains non-object values', () => {
		expect(() =>
			onLoginHandler({
				user: { _id: 'user-1' },
				methodName: 'login',
				methodArguments: ['verify-token', 123, null],
				connection: { id: 'conn-1', clientAddress: '127.0.0.1', httpHeaders: { 'user-agent': 'UA', host: 'localhost' } },
			} as unknown as ILoginAttempt),
		).to.not.throw();

		expect(sauEmit.callCount).to.equal(1);
		expect(sauEmit.firstCall.args).to.deep.equal([
			'sau.accounts.login',
			{
				userId: 'user-1',
				instanceId: 'instance-1',
				userAgent: 'UA',
				loginToken: '',
				connectionId: 'conn-1',
				clientAddress: '127.0.0.1',
				host: 'localhost',
			},
		]);
		expect(deviceEmit.callCount).to.equal(1);
		expect(deviceEmit.firstCall.args).to.deep.equal([
			'device-login',
			{
				userId: 'user-1',
				userAgent: 'UA',
				clientAddress: '127.0.0.1',
			},
		]);
	});

	it('should hash resume token when login options contain a string resume token', () => {
		onLoginHandler({
			user: { _id: 'user-1' },
			methodName: 'login',
			methodArguments: [{ resume: 'raw-token' }],
			connection: { id: 'conn-1', clientAddress: '127.0.0.1', httpHeaders: {} },
		} as unknown as ILoginAttempt);

		expect(sauEmit.callCount).to.equal(1);
		expect(sauEmit.firstCall.args[0]).to.equal('sau.accounts.login');
		expect(sauEmit.firstCall.args[1]).to.include({
			userId: 'user-1',
			loginToken: 'hashed:raw-token',
		});
		expect(deviceEmit.called).to.equal(false);
	});

	it('should not throw when connection metadata is missing on login or logout', () => {
		expect(() =>
			onLoginHandler({
				user: { _id: 'user-1' },
				methodName: 'verifyEmail',
				methodArguments: ['email-token'],
			} as unknown as ILoginAttempt),
		).to.not.throw();

		expect(sauEmit.callCount).to.equal(1);
		expect(sauEmit.firstCall.args).to.deep.equal([
			'sau.accounts.login',
			{
				userId: 'user-1',
				instanceId: 'instance-1',
				userAgent: '',
				loginToken: '',
				connectionId: '',
				clientAddress: '',
				host: '',
			},
		]);

		expect(() => onLogoutHandler({ user: { _id: 'user-1' } })).to.not.throw();
		expect(sauEmit.callCount).to.equal(2);
		expect(sauEmit.secondCall.args).to.deep.equal(['sau.accounts.logout', { userId: 'user-1', sessionId: '' }]);
	});

	it('should ignore login attempts without a user even if connection is undefined', () => {
		expect(() => onLoginHandler({ methodArguments: [] } as unknown as ILoginAttempt)).to.not.throw();
		expect(sauEmit.called).to.equal(false);
		expect(deviceEmit.called).to.equal(false);
	});
});
