import * as assert from 'node:assert';
import { describe, it } from 'node:test';
import { format } from 'node:util';

import { InputError } from '@rocket.chat/apps/protocol/dist/rpc/server';

import { notification, request } from '../../../../protocol/src/framing/jsonrpc';
import type { AppBridges } from '../../../../src/server/bridges';
import { hostImplementation, type HostContext } from '../../../../src/server/runtime/hostContract';

type Calls = { name: string; args: unknown[] }[];

const makeContext = (overrides: Partial<Record<'sendEmail' | 'getOne' | 'getCustom', (...args: unknown[]) => unknown>> = {}) => {
	const calls: Calls = [];
	const logs: string[] = [];

	const track =
		(name: string, result: unknown, override?: (...args: unknown[]) => unknown) =>
		async (...args: unknown[]) => {
			calls.push({ name, args });

			return override ? override(...args) : result;
		};

	const bridges = {
		getEmailBridge: () => ({ doSendEmail: track('doSendEmail', undefined, overrides.sendEmail) }),
		getRoleBridge: () => ({
			doGetOneByIdOrName: track('doGetOneByIdOrName', { id: 'r1' }, overrides.getOne),
			doGetCustomRoles: track('doGetCustomRoles', [{ id: 'r1' }], overrides.getCustom),
		}),
	} as unknown as AppBridges;

	const ctx: HostContext = {
		appId: 'real-app',
		bridges,
		debug: ((...args: unknown[]) => {
			logs.push(format(...(args as [string, ...unknown[]])));
		}) as unknown as HostContext['debug'],
		onReady: () => void calls.push({ name: 'onReady', args: [] }),
		onLog: (params) => void calls.push({ name: 'onLog', args: [params] }),
		onUnhandledError: (kind, error) => void calls.push({ name: 'onUnhandledError', args: [kind, error] }),
	};

	return { ctx, calls, logs };
};

describe('hostImplementation', () => {
	it('sends the email through doSendEmail with the context appId', async () => {
		const { ctx, calls } = makeContext();
		const email = { to: 'a@b.c', subject: 'Hi', text: 'body' };

		assert.strictEqual(await hostImplementation.call('email.sendEmail', { email }, ctx), undefined);
		assert.deepStrictEqual(calls, [{ name: 'doSendEmail', args: [email, 'real-app'] }]);
	});

	it('reads a role through doGetOneByIdOrName and returns the result unchanged', async () => {
		const { ctx, calls } = makeContext();

		assert.deepStrictEqual(await hostImplementation.call('role.getOneByIdOrName', { idOrName: 'admin' }, ctx), { id: 'r1' });
		assert.deepStrictEqual(calls, [{ name: 'doGetOneByIdOrName', args: ['admin', 'real-app'] }]);
	});

	it('passes the string APP_ID unchanged and takes the identity from the context', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('role.getOneByIdOrName', { idOrName: 'APP_ID' }, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doGetOneByIdOrName', args: ['APP_ID', 'real-app'] }]);
	});

	it('lists the custom roles through doGetCustomRoles and returns the result unchanged', async () => {
		const { ctx, calls } = makeContext();

		assert.deepStrictEqual(await hostImplementation.call('role.getCustomRoles', {}, ctx), [{ id: 'r1' }]);
		assert.deepStrictEqual(calls, [{ name: 'doGetCustomRoles', args: ['real-app'] }]);
	});

	it('returns what the do method returns when the permission check fails', async () => {
		const { ctx } = makeContext({ getOne: () => undefined, getCustom: () => undefined });

		assert.strictEqual(await hostImplementation.call('role.getOneByIdOrName', { idOrName: 'x' }, ctx), undefined);
		assert.strictEqual(await hostImplementation.call('role.getCustomRoles', {}, ctx), undefined);
	});

	for (const [path, params] of [
		['email.sendEmail', { email: { to: 'a@b.c', subject: 'Hi' }, appId: 'other' }],
		['role.getOneByIdOrName', { idOrName: 'admin', appId: 'other' }],
		['role.getCustomRoles', { appId: 'other' }],
	] as const) {
		it(`rejects an appId in the params of ${path}`, async () => {
			const { ctx, calls } = makeContext();

			await assert.rejects(hostImplementation.call(path, params, ctx), InputError);
			assert.deepStrictEqual(calls, []);
		});
	}

	describe('runtime notifications', () => {
		const cases = [
			['runtime.ready', {}, { name: 'onReady', args: [] }],
			['runtime.log', { params: ['a', 1] }, { name: 'onLog', args: [['a', 1]] }],
			['runtime.unhandledRejection', { error: 'stack' }, { name: 'onUnhandledError', args: ['unhandledRejection', 'stack'] }],
			['runtime.uncaughtException', { error: 'stack' }, { name: 'onUnhandledError', args: ['uncaughtException', 'stack'] }],
		] as const;

		for (const [path, params, expected] of cases) {
			it(`runs the hook of ${path} and sends no response`, async () => {
				const { ctx, calls } = makeContext();

				assert.strictEqual(await hostImplementation.dispatch(notification(path, params), ctx), undefined);
				assert.deepStrictEqual(calls, [expected]);
			});
		}
	});

	describe('failures', () => {
		it('answers -32000 with the name and stack of a failing handler', async () => {
			const { ctx } = makeContext({
				getCustom: () => {
					throw new Error('boom');
				},
			});

			const response = await hostImplementation.dispatch(request(1, 'role.getCustomRoles', {}), ctx);

			assert.ok(response && 'error' in response);
			assert.strictEqual(response.error.code, -32000);
			assert.strictEqual((response.error.data as { name: string }).name, 'Error');
			assert.match(String((response.error.data as { stack: string }).stack), /boom/);
		});

		it('logs the path of each call through the debug middleware', async () => {
			const { ctx, logs } = makeContext();

			await hostImplementation.call('role.getCustomRoles', {}, ctx);

			assert.ok(logs.some((line) => line.startsWith('Handling role.getCustomRoles')));
		});

		it('logs a failure and rethrows it', async () => {
			const { ctx, logs } = makeContext({
				getCustom: () => {
					throw new Error('boom');
				},
			});

			await assert.rejects(hostImplementation.call('role.getCustomRoles', {}, ctx), /boom/);
			assert.strictEqual(logs.length, 2);
			assert.match(logs[1], /^Error handling role\.getCustomRoles: Error: boom/);
		});
	});
});
