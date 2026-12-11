import * as assert from 'node:assert';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, it, afterEach, mock, before, after } from 'node:test';

import { AppStatus } from '@rocket.chat/apps-engine/definition/AppStatus';
import { LogMessageSeverity } from '@rocket.chat/apps-engine/definition/accessors';

import { isSuccessObject, request, success } from '../../../src/lib/jsonrpc';
import type { AppManager } from '../../../src/server/AppManager';
import type { ProxiedApp } from '../../../src/server/ProxiedApp';
import type { IParseAppPackageResult } from '../../../src/server/compiler';
import type { ILoggerStorageEntry } from '../../../src/server/logging';
import { AppApiManager, AppSettingsManager } from '../../../src/server/managers';
import { NodeRuntimeSubprocessController } from '../../../src/server/runtime/node/AppsEngineNodeRuntime';
import type { AppMetadataStorage, IAppStorageItem } from '../../../src/server/storage';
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
				info: { ...appPackage.info },
			} as IAppStorageItem;

			controller = new NodeRuntimeSubprocessController(manager, appPackage, appStorageItem);
			await controller.setupApp();
		},
		{ timeout: 60_000 },
	);

	afterEach(() => {
		mock.restoreAll();
		delete appStorageItem.logStoragePolicy;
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

	describe('log storage policy', () => {
		const logEntry = (severity: LogMessageSeverity, text: string) => ({
			severity,
			caller: 'test',
			method: 'executePostMessageSent',
			timestamp: new Date(),
			args: [text],
		});

		const logs: ILoggerStorageEntry = {
			appId: 'hello-world-test',
			method: 'executePostMessageSent',
			entries: [logEntry(LogMessageSeverity.DEBUG, 'call started'), logEntry(LogMessageSeverity.ERROR, 'call failed')],
			startTime: new Date(),
			endTime: new Date(),
			totalTime: 0,
			_createdAt: new Date(),
		};

		const deliverResult = () => controller['handleResultMessage'](success('requestId', { value: true, logs }));

		it('stores every entry when the admin chose no policy', async () => {
			const storeEntries = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve(null));

			await deliverResult();

			assert.strictEqual(storeEntries.mock.calls.length, 1);
			assert.deepStrictEqual(storeEntries.mock.calls[0].arguments[0], logs);
		});

		it("stores nothing when the admin chose 'none'", async () => {
			appStorageItem.logStoragePolicy = 'none';
			const storeEntries = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve(null));

			await deliverResult();

			assert.strictEqual(storeEntries.mock.calls.length, 0);
		});

		it("stores only error entries when the admin chose 'errors'", async () => {
			appStorageItem.logStoragePolicy = 'errors';
			const storeEntries = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve(null));

			await deliverResult();

			assert.strictEqual(storeEntries.mock.calls.length, 1);
			assert.deepStrictEqual(
				storeEntries.mock.calls[0].arguments[0].entries.map(({ severity }) => severity),
				[LogMessageSeverity.ERROR],
			);
		});

		describe('when the admin changes the policy while the app runs', () => {
			const settingsManager = (storedPolicy?: IAppStorageItem['logStoragePolicy']) =>
				new AppSettingsManager({
					getOneById: (appId: string) =>
						appId === appStorageItem.id ? ({ getStorageItem: () => appStorageItem } as ProxiedApp) : undefined,
					getStorage: () =>
						({
							updateLogStoragePolicy: (_id: string, policy: IAppStorageItem['logStoragePolicy']) => {
								storedPolicy = policy;
								return Promise.resolve(true);
							},
							retrieveOne: () => Promise.resolve({ ...appStorageItem, logStoragePolicy: storedPolicy }),
						}) as unknown as AppMetadataStorage,
					getBridges: () => manager.getBridges(),
				} as unknown as AppManager);

			it('follows a policy set on this server instance', async () => {
				await settingsManager().updateLogStoragePolicy(appStorageItem.id, 'none');
				const storeEntries = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve(null));

				await deliverResult();

				assert.strictEqual(storeEntries.mock.calls.length, 0);
			});

			it('follows a policy set on another server instance', async () => {
				await settingsManager('none').applyStoredLogStoragePolicy(appStorageItem.id);
				const storeEntries = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve(null));

				await deliverResult();

				assert.strictEqual(storeEntries.mock.calls.length, 0);
			});

			it("stores every entry again once the admin goes back to 'all'", async () => {
				const settings = settingsManager();
				await settings.updateLogStoragePolicy(appStorageItem.id, 'none');
				await settings.updateLogStoragePolicy(appStorageItem.id, 'all');
				const storeEntries = mock.method(controller['logStorage'], 'storeEntries', () => Promise.resolve(null));

				await deliverResult();

				assert.strictEqual(storeEntries.mock.calls.length, 1);
				assert.deepStrictEqual(storeEntries.mock.calls[0].arguments[0], logs);
			});
		});
	});
});
