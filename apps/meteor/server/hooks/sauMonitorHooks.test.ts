import { after, before, beforeEach, describe, it, mock } from 'node:test';

import type { ILoginAttempt } from '@rocket.chat/accounts';
import type { Session } from '@rocket.chat/ddp-server';
import { ConnectionLifecycle } from '@rocket.chat/ddp-server';
import { expect } from 'chai';
import sinon from 'sinon';

const onLogin = sinon.stub();
const onLogout = sinon.stub();
const sauEmit = sinon.stub();
const deviceEmit = sinon.stub();

let onLoginHandler: (info: ILoginAttempt) => void;
let onLogoutHandler: (info: { user?: { _id: string }; connection?: { id: string } }) => void;

describe('sauMonitorHooks', () => {
	const lifecycle = new ConnectionLifecycle();
	const session = { connection: { id: 'connection-id' } } as Session;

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
		mock.module('@rocket.chat/instance-status', {
			exports: {
				InstanceStatus: {
					id: () => 'instance-id',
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
		mock.module('../lib/realtime/sessions', { exports: { lifecycle } });
		mock.module('../services/sauMonitor/events', { exports: { sauEvents: { emit: sauEmit } } });
		mock.module('../services/device-management/events', { exports: { deviceManagementEvents: { emit: deviceEmit } } });

		await import('./sauMonitorHooks');
		[[onLoginHandler]] = onLogin.args;
		[[onLogoutHandler]] = onLogout.args;
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		sauEmit.reset();
		deviceEmit.reset();
	});

	it('tells the SAU monitor when a session connects and disconnects', () => {
		lifecycle.emit('connected', session);
		lifecycle.emit('disconnected', session);

		const data = { instanceId: 'instance-id', connectionId: 'connection-id' };
		expect(sauEmit.args).to.deep.equal([
			['sau.socket.connected', data],
			['sau.socket.disconnected', data],
		]);
	});

	[
		{ label: 'string', methodArguments: ['verify-token'] },
		{ label: 'number', methodArguments: [123] },
		{ label: 'null', methodArguments: [null] },
		{ label: 'non-array methodArguments', methodArguments: 'invalid' },
		{ label: 'non-string resume token', methodArguments: [{ resume: 123 }] },
	].forEach(({ label, methodArguments }) => {
		it(`should not throw when login arguments contain ${label}`, () => {
			expect(() =>
				onLoginHandler({
					user: { _id: 'user-1' },
					methodName: 'login',
					methodArguments,
					connection: { id: 'conn-1', clientAddress: '127.0.0.1', httpHeaders: { 'user-agent': 'UA', host: 'localhost' } },
				} as unknown as ILoginAttempt),
			).to.not.throw();

			expect(sauEmit.callCount).to.equal(1);
			expect(sauEmit.firstCall.args).to.deep.equal([
				'sau.accounts.login',
				{
					userId: 'user-1',
					instanceId: 'instance-id',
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
				instanceId: 'instance-id',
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
