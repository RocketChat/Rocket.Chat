import * as assert from 'node:assert';
import { describe, it } from 'node:test';
import { format } from 'node:util';

import { InputError } from '@rocket.chat/apps/protocol/dist/rpc/server';

import { notification, request } from '../../../../protocol/src/framing/jsonrpc';
import type { AppBridges } from '../../../../src/server/bridges';
import { hostImplementation, type HostContext } from '../../../../src/server/runtime/hostContract';

type Calls = { name: string; args: unknown[] }[];

const MESSAGE = { id: 'm1', room: { id: 'r1' }, sender: { id: 'u1' } };

const ROOM_METHODS = [
	'doCreate',
	'doGetById',
	'doGetByName',
	'doGetCreatorById',
	'doGetCreatorByName',
	'doGetDirectByUsernames',
	'doGetMembers',
	'doGetAllRooms',
	'doUpdate',
	'doCreateDiscussion',
	'doDelete',
	'doGetModerators',
	'doGetOwners',
	'doGetLeaders',
	'doGetMessages',
	'doRemoveUsers',
	'doGetUnreadByUser',
	'doGetUserUnreadMessageCount',
] as const;

/** The valid params of every room path, each with the names of the host method arguments they must reach, in order. */
const ROOM_PARAMS = {
	'room.create': { params: { room: { type: 'c' }, members: ['a'] }, args: [{ type: 'c' }, ['a']] },
	'room.getById': { params: { roomId: 'r1' }, args: ['r1'] },
	'room.getByName': { params: { roomName: 'general' }, args: ['general'] },
	'room.getCreatorById': { params: { roomId: 'r1' }, args: ['r1'] },
	'room.getCreatorByName': { params: { roomName: 'general' }, args: ['general'] },
	'room.getDirectByUsernames': { params: { usernames: ['a', 'b'] }, args: [['a', 'b']] },
	'room.getMembers': { params: { roomId: 'r1' }, args: ['r1'] },
	'room.getAllRooms': {
		params: { filters: { teams: true }, options: { limit: 10, skip: 0 } },
		args: [{ teams: true }, { limit: 10, skip: 0 }],
	},
	'room.update': { params: { room: { id: 'r1' }, members: ['a'] }, args: [{ id: 'r1' }, ['a']] },
	'room.createDiscussion': {
		params: { room: { creator: { id: 'u1' }, parentRoom: { id: 'r1' } }, parentMessage: MESSAGE, reply: 'hi', members: ['a'] },
		args: [{ creator: { id: 'u1' }, parentRoom: { id: 'r1' } }, MESSAGE, 'hi', ['a']],
	},
	'room.delete': { params: { room: 'r1' }, args: ['r1'] },
	'room.getModerators': { params: { roomId: 'r1' }, args: ['r1'] },
	'room.getOwners': { params: { roomId: 'r1' }, args: ['r1'] },
	'room.getLeaders': { params: { roomId: 'r1' }, args: ['r1'] },
	'room.getMessages': {
		params: { roomId: 'r1', options: { limit: 5, showThreadMessages: true } },
		args: ['r1', { limit: 5, showThreadMessages: true }],
	},
	'room.removeUsers': { params: { roomId: 'r1', usernames: ['a'] }, args: ['r1', ['a']] },
	'room.getUnreadByUser': {
		params: { roomId: 'r1', uid: 'u1', options: { limit: 5, skip: 0, sort: { createdAt: 'asc' }, showThreadMessages: true } },
		args: ['r1', 'u1', { limit: 5, skip: 0, sort: { createdAt: 'asc' }, showThreadMessages: true }],
	},
	'room.getUserUnreadMessageCount': { params: { roomId: 'r1', uid: 'u1' }, args: ['r1', 'u1'] },
} as const;

const USER_ENTRY = { id: 'u1', username: 'user', name: 'User' };
const NEW_USER = { username: 'bot', name: 'Bot' };
const EXPIRES = new Date(0);

/** The valid params of every user path, with the host method it calls and the arguments it must get, the app id included. */
const USER_CALLS = [
	{ path: 'user.getById', method: 'doGetById', params: { id: 'u1' }, args: ['u1', 'real-app'] },
	{ path: 'user.getByUsername', method: 'doGetByUsername', params: { username: 'user' }, args: ['user', 'real-app'] },
	{ path: 'user.getBySipExtension', method: 'doGetBySipExtension', params: { extension: '100' }, args: ['100', 'real-app'] },
	{ path: 'user.getAppUser', method: 'doGetAppUser', params: {}, args: ['real-app'] },
	{
		path: 'user.create',
		method: 'doCreate',
		params: { data: NEW_USER, options: { verified: true } },
		args: [NEW_USER, 'real-app', { verified: true }],
	},
	{
		path: 'user.update',
		method: 'doUpdate',
		params: { user: USER_ENTRY, updates: { statusText: 'brb', status: 'away' } },
		args: [USER_ENTRY, { statusText: 'brb', status: 'away' }, 'real-app'],
	},
	{ path: 'user.getUserUnreadMessageCount', method: 'doGetUserUnreadMessageCount', params: { uid: 'u1' }, args: ['u1', 'real-app'] },
	{ path: 'user.getUserRoomIds', method: 'doGetUserRoomIds', params: { userId: 'u1' }, args: ['u1', 'real-app'] },
	{
		path: 'user.deleteUsersCreatedByApp',
		method: 'doDeleteUsersCreatedByApp',
		params: { targetAppId: 'target-app', type: 'bot' },
		args: ['target-app', 'bot'],
	},
	{
		path: 'user.deactivate',
		method: 'doDeactivate',
		params: { userId: 'u1', confirmRelinquish: true },
		args: ['u1', true, 'real-app'],
	},
	{
		path: 'user.setActiveState',
		method: 'doSetActiveState',
		params: {
			userId: 'u1',
			state: { statusDefault: 'busy', statusSource: 'manual', statusText: 't', statusExpiresAt: EXPIRES, statusId: 's1' },
		},
		args: ['u1', { statusDefault: 'busy', statusSource: 'manual', statusText: 't', statusExpiresAt: EXPIRES, statusId: 's1' }, 'real-app'],
	},
	{ path: 'user.endActiveState', method: 'doEndActiveState', params: { userId: 'u1', statusId: 's1' }, args: ['u1', 'real-app', 's1'] },
] as const;

const makeContext = (
	overrides: Partial<Record<'sendEmail' | 'getOne' | 'getCustom' | 'getById' | 'create', (...args: unknown[]) => unknown>> = {},
) => {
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
		getMessageBridge: () => ({
			doGetById: track('doGetById', MESSAGE, overrides.getById),
			doCreate: track('doCreate', 'm1', overrides.create),
			doTyping: track('doTyping', undefined),
			doDelete: track('doDelete', undefined),
			doNotifyUser: track('doNotifyUser', undefined),
			doNotifyRoom: track('doNotifyRoom', undefined),
			doUpdate: track('doUpdate', undefined),
			doAddReaction: track('doAddReaction', undefined),
			doRemoveReaction: track('doRemoveReaction', undefined),
		}),
		getRoomBridge: () => Object.fromEntries(ROOM_METHODS.map((name) => [name, track(name, name === 'doCreate' ? 'r1' : undefined)])),
		getUserBridge: () =>
			Object.fromEntries(USER_CALLS.map(({ method }) => [method, track(method, method === 'doGetAppUser' ? USER_ENTRY : undefined)])),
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

	it('reads a message through doGetById with the context appId and returns the result unchanged', async () => {
		const { ctx, calls } = makeContext();

		assert.deepStrictEqual(await hostImplementation.call('message.getById', { messageId: 'm1' }, ctx), MESSAGE);
		assert.deepStrictEqual(calls, [{ name: 'doGetById', args: ['m1', 'real-app'] }]);
	});

	it('creates a message through doCreate with the context appId and returns the id', async () => {
		const { ctx, calls } = makeContext();

		assert.strictEqual(await hostImplementation.call('message.create', { message: MESSAGE }, ctx), 'm1');
		assert.deepStrictEqual(calls, [{ name: 'doCreate', args: [MESSAGE, 'real-app'] }]);
	});

	it('passes the arguments of message.notifyUser, message.delete and message.typing in the order of the bridge', async () => {
		const { ctx, calls } = makeContext();
		const user = { id: 'u2' };
		const options = { id: 'r1', scope: 'room', username: 'bot', isTyping: true };

		await hostImplementation.call('message.notifyUser', { user, message: MESSAGE }, ctx);
		await hostImplementation.call('message.delete', { message: MESSAGE, user }, ctx);
		await hostImplementation.call('message.typing', { options }, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doNotifyUser', args: [user, MESSAGE, 'real-app'] },
			{ name: 'doDelete', args: [MESSAGE, user, 'real-app'] },
			{ name: 'doTyping', args: [options, 'real-app'] },
		]);
	});

	it('accepts a change set of message.update with no room and no sender', async () => {
		const { ctx, calls } = makeContext();
		const message = { id: 'm1', editor: { id: 'u1' }, text: 'new' };

		await hostImplementation.call('message.update', { message }, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doUpdate', args: [message, 'real-app'] }]);
	});

	it('returns what doCreate returns when the permission check fails', async () => {
		const { ctx } = makeContext({ create: () => undefined });

		assert.strictEqual(await hostImplementation.call('message.create', { message: MESSAGE }, ctx), undefined);
	});

	it('passes the fields of the room paths to the host method in the order of the bridge, then the context appId', async () => {
		const { ctx, calls } = makeContext();

		for (const [path, { params }] of Object.entries(ROOM_PARAMS)) {
			await hostImplementation.call(path as keyof typeof ROOM_PARAMS, params as never, ctx);
		}

		assert.deepStrictEqual(
			calls,
			Object.values(ROOM_PARAMS).map(({ args }, index) => ({ name: ROOM_METHODS[index], args: [...args, 'real-app'] })),
		);
	});

	it('passes the fields of the user paths to the host method in the order of the bridge, the app id where the bridge puts it', async () => {
		for (const { path, method, params, args } of USER_CALLS) {
			const { ctx, calls } = makeContext();

			await hostImplementation.call(path, params as never, ctx);

			assert.deepStrictEqual(calls, [{ name: method, args }], path);
		}
	});

	it('calls doGetAppUser with the context appId only, and returns the app user', async () => {
		const { ctx, calls } = makeContext();

		assert.deepStrictEqual(await hostImplementation.call('user.getAppUser', {}, ctx), USER_ENTRY);
		assert.deepStrictEqual(calls, [{ name: 'doGetAppUser', args: ['real-app'] }]);
	});

	it('gives targetAppId, not the context appId, to doDeleteUsersCreatedByApp', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('user.deleteUsersCreatedByApp', { targetAppId: 'B', type: 'app' }, ctx);
		await hostImplementation.call('user.deleteUsersCreatedByApp', { targetAppId: 'APP_ID', type: 'bot' }, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doDeleteUsersCreatedByApp', args: ['B', 'app'] },
			{ name: 'doDeleteUsersCreatedByApp', args: ['APP_ID', 'bot'] },
		]);
	});

	it('rejects a user type of user.deleteUsersCreatedByApp that is not bot or app', async () => {
		const { ctx, calls } = makeContext();

		await assert.rejects(
			hostImplementation.call('user.deleteUsersCreatedByApp', { targetAppId: 'B', type: 'user' } as never, ctx),
			InputError,
		);
		assert.deepStrictEqual(calls, []);
	});

	it('rejects a key of user.update that the user updater does not send', async () => {
		const { ctx, calls } = makeContext();

		await assert.rejects(
			hostImplementation.call('user.update', { user: USER_ENTRY, updates: { roles: ['admin'] } } as never, ctx),
			InputError,
		);
		assert.deepStrictEqual(calls, []);
	});

	it('accepts user.create without options and user.endActiveState without a status id', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('user.create', { data: NEW_USER }, ctx);
		await hostImplementation.call('user.endActiveState', { userId: 'u1' }, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doCreate', args: [NEW_USER, 'real-app', undefined] },
			{ name: 'doEndActiveState', args: ['u1', 'real-app', undefined] },
		]);
	});

	it('passes the arguments of room.createDiscussion in the order of the bridge', async () => {
		const { ctx, calls } = makeContext();
		const room = { creator: { id: 'u1' }, parentRoom: { id: 'r1' }, displayName: 'd' };

		await hostImplementation.call('room.createDiscussion', { room, parentMessage: MESSAGE, reply: 'hi', members: ['a'] }, ctx);
		await hostImplementation.call('room.createDiscussion', { room, members: [] }, ctx);

		assert.deepStrictEqual(calls, [
			{ name: 'doCreateDiscussion', args: [room, MESSAGE, 'hi', ['a'], 'real-app'] },
			{ name: 'doCreateDiscussion', args: [room, undefined, undefined, [], 'real-app'] },
		]);
	});

	it('accepts a change set of room.update with only the id', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('room.update', { room: { id: 'r1' }, members: [] }, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doUpdate', args: [{ id: 'r1' }, [], 'real-app'] }]);
	});

	it('accepts a room without an id in room.create', async () => {
		const { ctx, calls } = makeContext();
		const room = { type: 'c', creator: { id: 'u1' }, displayName: 'd' };

		assert.strictEqual(await hostImplementation.call('room.create', { room, members: ['a'] }, ctx), 'r1');
		assert.deepStrictEqual(calls, [{ name: 'doCreate', args: [room, ['a'], 'real-app'] }]);
	});

	it('leaves the filters and options of room.getAllRooms to the defaults of the bridge', async () => {
		const { ctx, calls } = makeContext();

		await hostImplementation.call('room.getAllRooms', {}, ctx);

		assert.deepStrictEqual(calls, [{ name: 'doGetAllRooms', args: [undefined, undefined, 'real-app'] }]);
	});

	for (const [path, { params }] of Object.entries(ROOM_PARAMS)) {
		it(`rejects an appId in the params of ${path} and accepts the same params without it`, async () => {
			const rejected = makeContext();

			await assert.rejects(
				hostImplementation.call(path as keyof typeof ROOM_PARAMS, { ...params, appId: 'other' } as never, rejected.ctx),
				InputError,
			);
			assert.deepStrictEqual(rejected.calls, []);

			const accepted = makeContext();

			await hostImplementation.call(path as keyof typeof ROOM_PARAMS, params as never, accepted.ctx);
			assert.strictEqual(accepted.calls.length, 1);
		});
	}

	for (const { path, params } of USER_CALLS) {
		it(`rejects an appId in the params of ${path} and accepts the same params without it`, async () => {
			const rejected = makeContext();

			await assert.rejects(hostImplementation.call(path, { ...params, appId: 'other' } as never, rejected.ctx), InputError);
			assert.deepStrictEqual(rejected.calls, []);

			const accepted = makeContext();

			await hostImplementation.call(path, params as never, accepted.ctx);
			assert.strictEqual(accepted.calls.length, 1);
		});
	}

	for (const [path, params] of [
		['email.sendEmail', { email: { to: 'a@b.c', subject: 'Hi' }, appId: 'other' }],
		['role.getOneByIdOrName', { idOrName: 'admin', appId: 'other' }],
		['role.getCustomRoles', { appId: 'other' }],
		['message.create', { message: MESSAGE, appId: 'other' }],
		['message.update', { message: { id: 'm1', editor: { id: 'u1' } }, appId: 'other' }],
		['message.notifyUser', { user: { id: 'u1' }, message: MESSAGE, appId: 'other' }],
		['message.notifyRoom', { room: { id: 'r1' }, message: MESSAGE, appId: 'other' }],
		['message.typing', { options: { id: 'r1', isTyping: true }, appId: 'other' }],
		['message.getById', { messageId: 'm1', appId: 'other' }],
		['message.delete', { message: MESSAGE, user: { id: 'u1' }, appId: 'other' }],
		['message.addReaction', { messageId: 'm1', userId: 'u1', reaction: ':a:', appId: 'other' }],
		['message.removeReaction', { messageId: 'm1', userId: 'u1', reaction: ':a:', appId: 'other' }],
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
