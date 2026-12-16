import * as assert from 'node:assert';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, it, afterEach, mock, before, after } from 'node:test';

import { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus';

import {
	INVALID_PARAMS,
	INVALID_REQUEST,
	METHOD_NOT_FOUND,
	SERVER_ERROR,
	isErrorObject,
	isSuccessObject,
	notification,
	request,
} from '../../../protocol/src/framing/jsonrpc';
import type { AppManager } from '../../../src/server/AppManager';
import type { IParseAppPackageResult } from '../../../src/server/compiler';
import { AppApiManager } from '../../../src/server/managers';
import { NodeRuntimeSubprocessController } from '../../../src/server/runtime/node/AppsEngineNodeRuntime';
import type { IAppStorageItem } from '../../../src/server/storage';
import { TestInfastructureSetup } from '../../test-data/utilities';

// Exercises the platform-agnostic message loop in BaseRuntimeSubprocessController
// through its concrete Node implementation.
describe('BaseRuntimeSubprocessController', () => {
	let manager: AppManager;
	let controller: NodeRuntimeSubprocessController;
	let appPackage: IParseAppPackageResult;
	let appStorageItem: IAppStorageItem;

	before(
		async () => {
			const infrastructure = new TestInfastructureSetup();
			manager = infrastructure.getMockManager();

			const api = new AppApiManager(manager);
			manager.getApiManager = () => api;

			const appPackageBuffer = await fs.readFile(path.join(__dirname, '../../test-data/apps/hello-world-test_0.0.1.zip'));
			appPackage = await manager.getParser().unpackageApp(appPackageBuffer);

			appStorageItem = {
				id: 'hello-world-test',
				status: AppStatus.MANUALLY_ENABLED,
			} as IAppStorageItem;

			controller = new NodeRuntimeSubprocessController(manager, appPackage, appStorageItem);
			await controller.setupApp();
		},
		{ timeout: 60_000 },
	);

	afterEach(() => {
		mock.restoreAll();
	});

	after(
		async () => {
			await controller?.stopApp();
		},
		{ timeout: 30_000 },
	);

	it('correctly identifies a call to the message bridge', { timeout: 15_000 }, async () => {
		const messageBridge = manager.getBridges().getMessageBridge();
		const doCreateSpy = mock.method(messageBridge, 'doCreate', () => Promise.resolve('random-message-id'));

		const messageParam = {
			room: { id: '123' },
			sender: { id: '456' },
			text: 'Hello World',
			alias: 'alias',
			avatarUrl: 'https://avatars.com/123',
		};

		const response = await controller['handleBridgeMessage'](
			request('requestId', 'bridges:getMessageBridge:doCreate', [messageParam, 'APP_ID']),
		);

		assert.ok(isSuccessObject(response));

		const { id, result } = response;

		assert.strictEqual(doCreateSpy.mock.calls.length, 1);
		assert.deepStrictEqual(doCreateSpy.mock.calls[0].arguments, [messageParam, '9c1d62ca-e40f-456f-8601-17c823a16c68']);

		assert.strictEqual(id, 'requestId');
		assert.strictEqual(result, 'random-message-id');
	});

	it('answers an unknown bridge, a non-"do" method and a missing method with METHOD_NOT_FOUND', async () => {
		for (const method of [
			'bridges:getNoSuchBridge:doCreate',
			'bridges:getMessageBridge:create',
			'bridges:getMessageBridge:doNoSuchMethod',
		]) {
			const response = await controller['handleBridgeMessage'](request('requestId', method, []));

			assert.ok(isErrorObject(response), method);
			assert.strictEqual(response.error.code, METHOD_NOT_FOUND, method);
		}
	});

	it('answers params that are not an array with INVALID_PARAMS', async () => {
		const response = await controller['handleBridgeMessage'](request('requestId', 'bridges:getMessageBridge:doCreate', {}));

		assert.ok(isErrorObject(response));
		assert.strictEqual(response.error.code, INVALID_PARAMS);
	});

	describe('a failure on the host side', () => {
		const answerOf = async (method: string, params: unknown[] = []) => {
			const send = mock.method(controller['messenger'], 'send', () => Promise.resolve());

			await controller['handleIncomingMessage'](request('requestId', method, params));

			assert.strictEqual(send.mock.calls.length, 1);

			return send.mock.calls[0].arguments[0];
		};

		it('answers SERVER_ERROR with the name and stack of an Error that a bridge method throws', async () => {
			mock.method(manager.getBridges().getMessageBridge(), 'doCreate', () => Promise.reject(new Error('room not found')));

			const response = await answerOf('bridges:getMessageBridge:doCreate', [{}, 'APP_ID']);

			assert.ok(isErrorObject(response));
			assert.strictEqual(response.error.code, SERVER_ERROR);
			assert.strictEqual(response.error.message, 'room not found');
			assert.strictEqual(response.error.data?.name, 'Error');
			assert.strictEqual(typeof response.error.data?.stack, 'string');
		});

		it('answers SERVER_ERROR with the name and stack of an Error that a bridge getter throws', async () => {
			mock.method(manager.getBridges(), 'getMessageBridge', () => {
				throw new TypeError('bridge unavailable');
			});

			const response = await answerOf('bridges:getMessageBridge:doCreate', [{}, 'APP_ID']);

			assert.ok(isErrorObject(response));
			assert.strictEqual(response.error.code, SERVER_ERROR);
			assert.strictEqual(response.error.message, 'bridge unavailable');
			assert.strictEqual(response.error.data?.name, 'TypeError');
			assert.strictEqual(typeof response.error.data?.stack, 'string');
		});

		const cases = [
			['a string', 'plain failure', 'plain failure'],
			['null', null, 'null'],
			['a plain object', { reason: 'nope' }, '[object Object]'],
			['an object without a prototype', Object.create(null), '[object Object]'],
		] as const;

		cases.forEach(([label, thrown, text]) => {
			it(`answers SERVER_ERROR without a stack when a bridge method throws ${label}, and keeps answering`, async () => {
				mock.method(manager.getBridges().getMessageBridge(), 'doCreate', () => Promise.reject(thrown));

				const failure = await answerOf('bridges:getMessageBridge:doCreate', [{}, 'APP_ID']);

				assert.ok(isErrorObject(failure));
				assert.strictEqual(failure.error.code, SERVER_ERROR);
				assert.strictEqual(failure.error.message, text);
				assert.strictEqual(failure.error.data?.stack, undefined);

				mock.restoreAll();
				mock.method(manager.getBridges().getMessageBridge(), 'doCreate', () => Promise.resolve('random-message-id'));

				const next = await answerOf('bridges:getMessageBridge:doCreate', [{}, 'APP_ID']);

				assert.ok(isSuccessObject(next));
				assert.strictEqual(next.result, 'random-message-id');
			});
		});
	});

	describe('a message of the host contract', () => {
		const requestOf = (method: string, params?: unknown) => {
			const message: Record<string, unknown> = { jsonrpc: '2.0', id: 'requestId', method };

			if (params !== undefined) {
				message.params = params;
			}

			return message;
		};

		const handle = async (message: unknown) => {
			const send = mock.method(controller['messenger'], 'send', () => Promise.resolve());

			await controller['handleIncomingMessage'](message as never);

			return send;
		};

		const answerOf = async (message: unknown) => {
			const send = await handle(message);

			assert.strictEqual(send.mock.calls.length, 1);

			return send.mock.calls[0].arguments[0];
		};

		const expectErrorCode = async (message: unknown, code: number, label = JSON.stringify(message)) => {
			const response = await answerOf(message);

			assert.ok(isErrorObject(response), label);
			assert.strictEqual(response.error.code, code, label);
		};

		it('routes runtime.ready to the ready event and sends no response', async () => {
			const onReady = mock.fn();
			controller.on('ready', onReady);

			const send = await handle(notification('runtime.ready', {}));

			controller.off('ready', onReady);
			assert.strictEqual(onReady.mock.calls.length, 1);
			assert.strictEqual(send.mock.calls.length, 0);
		});

		it('routes runtime.log to the host log and sends no response', async () => {
			const log = mock.method(console, 'log', () => undefined);

			const send = await handle(notification('runtime.log', { params: ['a line', 2] }));

			assert.deepStrictEqual(log.mock.calls[0].arguments, ['SUBPROCESS LOG', ['a line', 2]]);
			assert.strictEqual(send.mock.calls.length, 0);
		});

		['unhandledRejection', 'uncaughtException'].forEach((kind) => {
			it(`routes runtime.${kind} to the log storage with the error text and sends no response`, async () => {
				const store = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve({} as never));

				const send = await handle(notification(`runtime.${kind}`, { error: 'Error: it broke\n    at here' }));

				assert.strictEqual(send.mock.calls.length, 0);
				assert.strictEqual(store.mock.calls.length, 1);

				const entry = store.mock.calls[0].arguments[0] as { appId: string; method: string; entries: { args: unknown[] }[] };

				assert.strictEqual(entry.appId, controller['getAppId']());
				assert.strictEqual(entry.method, `runtime:${kind}`);
				assert.deepStrictEqual(entry.entries[0].args, ['Error: it broke\n    at here']);
			});
		});

		it('answers an unknown method with METHOD_NOT_FOUND', async () => {
			await expectErrorCode(requestOf('foo.bar', {}), METHOD_NOT_FOUND);
		});

		it('answers a method that reads as an object key with METHOD_NOT_FOUND and runs no host method', async () => {
			const doSendEmail = mock.method(manager.getBridges().getEmailBridge(), 'doSendEmail', () => Promise.resolve());

			for (const method of ['__proto__', 'constructor', 'email.constructor', 'email.send.extra', 'email.sendEmail.extra', '']) {
				await expectErrorCode(requestOf(method, {}), METHOD_NOT_FOUND, method);
			}

			assert.strictEqual(doSendEmail.mock.calls.length, 0);
		});

		it('answers a request with no params member and one with params null with INVALID_PARAMS', async () => {
			const doGetCustomRoles = mock.method(manager.getBridges().getRoleBridge(), 'doGetCustomRoles', () => Promise.resolve([]));

			await expectErrorCode(requestOf('role.getCustomRoles'), INVALID_PARAMS, 'no params');
			await expectErrorCode(requestOf('role.getCustomRoles', null), INVALID_PARAMS, 'null params');

			assert.strictEqual(doGetCustomRoles.mock.calls.length, 0);
		});

		it('answers runtime.ready sent as a request with INVALID_REQUEST and fires no ready event', async () => {
			const onReady = mock.fn();
			controller.on('ready', onReady);

			await expectErrorCode(requestOf('runtime.ready', {}), INVALID_REQUEST);

			controller.off('ready', onReady);
			assert.strictEqual(onReady.mock.calls.length, 0);
		});

		it('logs the app id and the method in the same line when it fails a notification', async () => {
			const logged = mock.method(console, 'error', () => undefined);

			await handle(notification('foo.bar', {}));

			const line = String(logged.mock.calls[0].arguments[0]);

			assert.ok(line.includes(controller['getAppId']()));
			assert.ok(line.includes('The host failed a "foo.bar" notification'));
		});

		it('runs no handler for an email request sent as a notification, sends no response and logs the failure', async () => {
			const doSendEmail = mock.method(manager.getBridges().getEmailBridge(), 'doSendEmail', () => Promise.resolve());
			const logged = mock.method(console, 'error', () => undefined);

			const send = await handle(notification('email.sendEmail', { email: { to: ['a@b.c'], from: 'd@e.f', subject: 's' } }));

			assert.strictEqual(doSendEmail.mock.calls.length, 0);
			assert.strictEqual(send.mock.calls.length, 0);
			assert.strictEqual(logged.mock.calls.length, 1);
			assert.match(String(logged.mock.calls[0].arguments[0]), /email\.sendEmail/);
		});

		(
			[
				['an unknown notification', notification('foo.bar', {})],
				['runtime.log with invalid params', notification('runtime.log', { params: 'x' })],
			] as const
		).forEach(([label, message]) => {
			it(`sends no response and logs the failure of ${label}, and the next request still gets its response`, async () => {
				const logged = mock.method(console, 'error', () => undefined);
				mock.method(manager.getBridges().getRoleBridge(), 'doGetCustomRoles', () => Promise.resolve([]));

				const send = await handle(message);

				assert.strictEqual(send.mock.calls.length, 0);
				assert.strictEqual(logged.mock.calls.length, 1);
				assert.ok(String(logged.mock.calls[0].arguments[0]).includes(controller['getAppId']()));

				const response = await answerOf(requestOf('role.getCustomRoles', {}));

				assert.ok(isSuccessObject(response));
				assert.deepStrictEqual(response.result, []);
			});
		});

		it('gives a host method the app id of the controller and returns its result', async () => {
			const role = { _id: 'admin', name: 'admin' };
			const doGetOneByIdOrName = mock.method(manager.getBridges().getRoleBridge(), 'doGetOneByIdOrName', () => Promise.resolve(role));

			const response = await answerOf(requestOf('role.getOneByIdOrName', { idOrName: 'admin' }));

			assert.deepStrictEqual(doGetOneByIdOrName.mock.calls[0].arguments, ['admin', controller['getAppId']()]);
			assert.ok(isSuccessObject(response));
			assert.deepStrictEqual(response.result, role);
		});

		describe('with the message paths', () => {
			const message = { id: 'm1', room: { id: 'r1' }, sender: { id: 'u1' } };

			it('runs the handler of message.getById with valid params and answers with its result', async () => {
				const doGetById = mock.method(manager.getBridges().getMessageBridge(), 'doGetById', () => Promise.resolve(message as never));

				const response = await answerOf(requestOf('message.getById', { messageId: 'm1' }));

				assert.strictEqual(doGetById.mock.calls.length, 1);
				assert.ok(isSuccessObject(response));
				assert.deepStrictEqual(response.result, message);
			});

			it('gives the host method of message.getById the app id of the controller', async () => {
				const doGetById = mock.method(manager.getBridges().getMessageBridge(), 'doGetById', () => Promise.resolve(message as never));

				await answerOf(requestOf('message.getById', { messageId: 'm1' }));

				assert.deepStrictEqual(doGetById.mock.calls[0].arguments, ['m1', controller['getAppId']()]);
			});

			it('answers a message method that reads as an object key with METHOD_NOT_FOUND and runs no host method', async () => {
				const doGetById = mock.method(manager.getBridges().getMessageBridge(), 'doGetById', () => Promise.resolve(message as never));

				for (const method of ['message.constructor', 'message.getById.extra']) {
					await expectErrorCode(requestOf(method, { messageId: 'm1' }), METHOD_NOT_FOUND, method);
				}

				assert.strictEqual(doGetById.mock.calls.length, 0);
			});

			it('answers INVALID_PARAMS and runs no host method for message.getById with a bad input', async () => {
				const doGetById = mock.method(manager.getBridges().getMessageBridge(), 'doGetById', () => Promise.resolve(message as never));

				await expectErrorCode(requestOf('message.getById', { messageId: 'm1', extra: 1 }), INVALID_PARAMS, 'unknown field');
				await expectErrorCode(requestOf('message.getById', { messageId: { $ne: null } }), INVALID_PARAMS, 'wrong type');
				await expectErrorCode(requestOf('message.getById', ['m1']), INVALID_PARAMS, 'positional params');
				await expectErrorCode(requestOf('message.getById', { messageId: 'm1', appId: 'B' }), INVALID_PARAMS, 'identity in params');

				assert.strictEqual(doGetById.mock.calls.length, 0);
			});

			it('runs no handler for message.getById sent as a notification, sends no response and logs the failure', async () => {
				const doGetById = mock.method(manager.getBridges().getMessageBridge(), 'doGetById', () => Promise.resolve(message as never));
				const logged = mock.method(console, 'error', () => undefined);

				const send = await handle(notification('message.getById', { messageId: 'm1' }));

				assert.strictEqual(doGetById.mock.calls.length, 0);
				assert.strictEqual(send.mock.calls.length, 0);
				assert.strictEqual(logged.mock.calls.length, 1);
				assert.match(String(logged.mock.calls[0].arguments[0]), /message\.getById/);
			});

			it('gives the host method of message.addReaction exactly the values of the params and the app id', async () => {
				const doAddReaction = mock.method(manager.getBridges().getMessageBridge(), 'doAddReaction', () => Promise.resolve());

				const response = await answerOf(requestOf('message.addReaction', { messageId: 'm1', userId: 'u1', reaction: ':smile:' }));

				assert.ok(isSuccessObject(response));
				assert.deepStrictEqual(doAddReaction.mock.calls[0].arguments, ['m1', 'u1', ':smile:', controller['getAppId']()]);
			});
		});

		describe('with the appResource paths', () => {
			const command = { command: 'cmd', i18nDescription: 'd', i18nParamsExample: 'p', providesPreview: false };

			/** Runs the test body with the controller in the given state, and puts the state back after it. */
			const inState = async (state: string, body: () => Promise<void>) => {
				const previous = controller['state'];

				controller['state'] = state as never;

				try {
					await body();
				} finally {
					controller['state'] = previous;
				}
			};

			const recordCommands = () => {
				const addCommand = mock.fn(async () => undefined);

				mock.method(manager, 'getCommandManager', () => ({ addCommand }) as never);

				return addCommand;
			};

			it('answers a slash command registration with null and registers nothing during a restart', async () => {
				const addCommand = recordCommands();

				await inState('restarting', async () => {
					const response = await answerOf(requestOf('appResource.provideSlashCommand', { command }));

					assert.ok(isSuccessObject(response));
					assert.strictEqual(response.result, null);
				});

				assert.strictEqual(addCommand.mock.callCount(), 0);
			});

			it('registers the slash command once the restart is over', async () => {
				const addCommand = recordCommands();

				await inState('ready', async () => {
					const response = await answerOf(requestOf('appResource.provideSlashCommand', { command }));

					assert.ok(isSuccessObject(response));
				});

				assert.deepStrictEqual(
					addCommand.mock.calls.map((call) => call.arguments),
					[[controller['getAppId'](), command]],
				);
			});

			it('answers INVALID_PARAMS to a slash command registration with invalid params during a restart', async () => {
				const addCommand = recordCommands();

				await inState('restarting', () =>
					expectErrorCode(requestOf('appResource.provideSlashCommand', { command: { name: 'x' } }), INVALID_PARAMS),
				);

				assert.strictEqual(addCommand.mock.callCount(), 0);
			});

			it('runs the handler of another procedure during a restart', async () => {
				const doGetById = mock.method(manager.getBridges().getMessageBridge(), 'doGetById', () => Promise.resolve({ id: 'm1' } as never));

				await inState('restarting', async () => {
					const response = await answerOf(requestOf('message.getById', { messageId: 'm1' }));

					assert.ok(isSuccessObject(response));
					assert.deepStrictEqual(response.result, { id: 'm1' });
				});

				assert.strictEqual(doGetById.mock.callCount(), 1);
			});
		});

		describe('with the user paths', () => {
			const appUser = { id: 'u1', username: 'app.user' };

			it('runs the handler of user.getAppUser with {} and gives the host method the app id of the controller', async () => {
				const doGetAppUser = mock.method(manager.getBridges().getUserBridge(), 'doGetAppUser', () => Promise.resolve(appUser as never));

				const response = await answerOf(requestOf('user.getAppUser', {}));

				assert.deepStrictEqual(
					doGetAppUser.mock.calls.map((call) => call.arguments),
					[[controller['getAppId']()]],
				);
				assert.ok(isSuccessObject(response));
				assert.deepStrictEqual(response.result, appUser);
			});

			it('answers a user.getAppUser request with no params member and one with params null with INVALID_PARAMS', async () => {
				const doGetAppUser = mock.method(manager.getBridges().getUserBridge(), 'doGetAppUser', () => Promise.resolve(appUser as never));

				await expectErrorCode(requestOf('user.getAppUser'), INVALID_PARAMS, 'no params');
				await expectErrorCode(requestOf('user.getAppUser', null), INVALID_PARAMS, 'null params');

				assert.strictEqual(doGetAppUser.mock.calls.length, 0);
			});
		});

		it('still runs a bridges: method with the app id in place of APP_ID', async () => {
			const doCreate = mock.method(manager.getBridges().getMessageBridge(), 'doCreate', () => Promise.resolve('random-message-id'));

			const response = await answerOf(request('requestId', 'bridges:getMessageBridge:doCreate', [{}, 'APP_ID']));

			assert.deepStrictEqual(doCreate.mock.calls[0].arguments, [{}, controller['getAppId']()]);
			assert.ok(isSuccessObject(response));
			assert.strictEqual(response.result, 'random-message-id');
		});
	});
});
