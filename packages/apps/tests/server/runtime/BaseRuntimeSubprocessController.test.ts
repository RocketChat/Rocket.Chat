import * as assert from 'node:assert';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, it, afterEach, mock, before, after } from 'node:test';

import { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus';

import {
	INVALID_PARAMS,
	METHOD_NOT_FOUND,
	SERVER_ERROR,
	isErrorObject,
	isSuccessObject,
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
});
