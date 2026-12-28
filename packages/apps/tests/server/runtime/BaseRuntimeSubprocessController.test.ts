import * as assert from 'node:assert';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, it, afterEach, mock, before, after } from 'node:test';

import { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus';

import { isSuccessObject, request } from '../../../src/lib/jsonrpc';
import type { AppManager } from '../../../src/server/AppManager';
import type { IParseAppPackageResult } from '../../../src/server/compiler';
import { AppApiManager } from '../../../src/server/managers';
import { NodeRuntimeSubprocessController } from '../../../src/server/runtime/node/AppsEngineNodeRuntime';
import type { IAppStorageItem } from '../../../src/server/storage';
import { TestInfastructureSetup } from '../../test-data/utilities';

// Exercises the platform-agnostic message loop in BaseRuntimeSubprocessController
// through its concrete Node implementation.
describe('BaseRuntimeSubprocessController', () => {
	const originalBridgeTimeout = process.env.APPS_ENGINE_BRIDGE_TIMEOUT;
	const originalRuntimeTimeout = process.env.APPS_ENGINE_RUNTIME_TIMEOUT;
	let manager: AppManager;
	let controller: NodeRuntimeSubprocessController;
	let appPackage: IParseAppPackageResult;
	let appStorageItem: IAppStorageItem;

	before(
		async () => {
			delete process.env.APPS_ENGINE_BRIDGE_TIMEOUT;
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
		delete process.env.APPS_ENGINE_BRIDGE_TIMEOUT;
		if (originalRuntimeTimeout === undefined) {
			delete process.env.APPS_ENGINE_RUNTIME_TIMEOUT;
		} else {
			process.env.APPS_ENGINE_RUNTIME_TIMEOUT = originalRuntimeTimeout;
		}
		mock.restoreAll();
	});

	after(
		async () => {
			if (originalBridgeTimeout !== undefined) {
				process.env.APPS_ENGINE_BRIDGE_TIMEOUT = originalBridgeTimeout;
			}
			await controller?.stopApp();
		},
		{ timeout: 30_000 },
	);

	it('defaults to the same request timeout the host uses', () => {
		const { spawnargs } = (controller as unknown as { process: { spawnargs: string[] } }).process;
		const timeoutArgIndex = spawnargs.indexOf('--requestTimeout');

		assert.notStrictEqual(timeoutArgIndex, -1);
		assert.strictEqual(spawnargs[timeoutArgIndex + 1], String((controller as unknown as { options: { timeout: number } }).options.timeout));
	});

	it('inherits the configured host timeout even when the bridge timeout is shorter', () => {
		process.env.APPS_ENGINE_RUNTIME_TIMEOUT = '45000';
		const configured = new NodeRuntimeSubprocessController(manager, appPackage, appStorageItem);
		const { args } = configured['buildProcessConfiguration']();
		assert.strictEqual(args[args.indexOf('--requestTimeout') + 1], '45000');

		process.env.APPS_ENGINE_BRIDGE_TIMEOUT = '10000';
		const { args: overridden } = configured['buildProcessConfiguration']();
		assert.strictEqual(overridden[overridden.indexOf('--requestTimeout') + 1], '45000');
	});

	it('uses the same default in both processes for invalid runtime timeouts', () => {
		for (const invalid of ['0', '0.5', '2147483648']) {
			process.env.APPS_ENGINE_RUNTIME_TIMEOUT = invalid;
			const configured = new NodeRuntimeSubprocessController(manager, appPackage, appStorageItem);
			const { args } = configured['buildProcessConfiguration']();
			assert.strictEqual(configured['options'].timeout, 30_000);
			assert.strictEqual(args[args.indexOf('--requestTimeout') + 1], '30000');
		}
	});

	it('allows a longer bridge timeout without extending the host timeout', () => {
		process.env.APPS_ENGINE_RUNTIME_TIMEOUT = '45000';
		process.env.APPS_ENGINE_BRIDGE_TIMEOUT = '90000';
		const configured = new NodeRuntimeSubprocessController(manager, appPackage, appStorageItem);
		const { args } = configured['buildProcessConfiguration']();

		assert.strictEqual(args[args.indexOf('--requestTimeout') + 1], '90000');
		assert.strictEqual(configured['options'].timeout, 45_000);
	});

	it('falls back to the host timeout for invalid bridge timeouts', () => {
		for (const invalid of ['0', 'invalid', '2147483648']) {
			process.env.APPS_ENGINE_BRIDGE_TIMEOUT = invalid;
			const { args } = controller['buildProcessConfiguration']();
			assert.strictEqual(args[args.indexOf('--requestTimeout') + 1], String(controller['options'].timeout));
		}
	});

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
});
