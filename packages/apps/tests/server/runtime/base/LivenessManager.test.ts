import * as assert from 'node:assert';
import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:stream';
import { describe, it, beforeEach, afterEach, mock, type Mock } from 'node:test';

import debugFactory from 'debug';

import { BaseRuntimeSubprocessController } from '../../../../src/server/runtime/base/BaseRuntimeSubprocessController';
import { COMMAND_PING, LivenessManager } from '../../../../src/server/runtime/base/LivenessManager';
import { ProcessMessenger } from '../../../../src/server/runtime/base/ProcessMessenger';

describe('LivenessManager ping mechanism', () => {
	const PING_INTERVAL_MS = 100;
	const PING_TIMEOUT_MS = 50;
	const CONSECUTIVE_TIMEOUT_LIMIT = 3;
	const MAX_RESTARTS = Infinity;
	const RESTART_ATTEMPT_DELAY_MS = 10;

	let mockController: BaseRuntimeSubprocessController;
	let mockMessenger: ProcessMessenger;
	let mockSubprocess: ChildProcess;
	let debug: debug.Debugger;
	let livenessManager: LivenessManager;
	let controllerEventEmitter: EventEmitter;
	let subprocessEventEmitter: EventEmitter;
	let sendMock: Mock<ProcessMessenger['send']>;

	beforeEach(() => {
		debug = debugFactory('test:liveness-manager');
		mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
		mock.timers.setTime(0);

		// Create event emitters for controller and subprocess
		controllerEventEmitter = new EventEmitter();
		subprocessEventEmitter = new EventEmitter();

		// Mock controller
		mockController = {
			getProcessState: () => 'ready',
			restartApp: async () => Promise.resolve(),
			stopApp: async () => Promise.resolve(),
			on: (event: string, listener: (...args: any[]) => void) => {
				controllerEventEmitter.on(event, listener);
				return mockController;
			},
			once: (event: string, listener: (...args: any[]) => void) => {
				controllerEventEmitter.once(event, listener);
				return mockController;
			},
			off: (event: string, listener: (...args: any[]) => void) => {
				controllerEventEmitter.off(event, listener);
				return mockController;
			},
			emit: (event: string, ...args: any[]) => {
				return controllerEventEmitter.emit(event, ...args);
			},
			addListener: () => mockController,
			removeListener: () => mockController,
			removeAllListeners: () => mockController,
			setMaxListeners: () => mockController,
			getMaxListeners: () => 10,
			listeners: (): any[] => [],
			rawListeners: (): any[] => [],
			listenerCount: (): number => 0,
			prependListener: () => mockController,
			prependOnceListener: () => mockController,
			eventNames: (): string[] => [],
		} as unknown as BaseRuntimeSubprocessController;

		// Mock subprocess
		mockSubprocess = {
			pid: 12345,
			once: (event: string, listener: (...args: any[]) => void) => {
				subprocessEventEmitter.once(event, listener);
				return mockSubprocess;
			},
			on: () => mockSubprocess,
			off: () => mockSubprocess,
			emit: (event: string, ...args: any[]) => {
				return subprocessEventEmitter.emit(event, ...args);
			},
		} as unknown as ChildProcess;

		// Mock messenger
		mockMessenger = new ProcessMessenger();
		mockMessenger.setReceiver(mockSubprocess);

		sendMock = mock.method(mockMessenger, 'send', () => Promise.resolve());

		// Create LivenessManager with fast ping options for testing
		livenessManager = new LivenessManager(
			{
				controller: mockController,
				messenger: mockMessenger,
				debug,
			},
			{
				pingTimeoutInMS: PING_TIMEOUT_MS,
				pingIntervalInMS: PING_INTERVAL_MS,
				consecutiveTimeoutLimit: CONSECUTIVE_TIMEOUT_LIMIT,
				maxRestarts: MAX_RESTARTS,
				restartAttemptDelayInMS: RESTART_ATTEMPT_DELAY_MS,
			},
		);

		livenessManager.attach(mockSubprocess);
	});

	afterEach(() => {
		// Stop the liveness manager to clean up intervals
		livenessManager.stop();

		// Clear all event listeners
		controllerEventEmitter.removeAllListeners();
		subprocessEventEmitter.removeAllListeners();

		mock.timers.reset();
		sendMock.mock.restore();
	});

	it('should update lastHeartbeatTimestamp when heartbeat event is emitted', () => {
		controllerEventEmitter.emit('constructed');

		const initialTimestamp = livenessManager.getRuntimeData().lastHeartbeatTimestamp;
		assert.strictEqual(initialTimestamp, 0);

		mock.timers.tick(50);

		controllerEventEmitter.emit('heartbeat');

		const newTimestamp = livenessManager.getRuntimeData().lastHeartbeatTimestamp;
		assert.strictEqual(newTimestamp, 50);
	});

	it('should ping when heartbeat is stale', () => {
		controllerEventEmitter.emit('constructed');

		mock.timers.tick(PING_INTERVAL_MS);

		assert.strictEqual(sendMock.mock.calls.length, 1);
		assert.deepStrictEqual(sendMock.mock.calls[0].arguments, [COMMAND_PING]);
	});

	it('should not ping when heartbeat is recent', () => {
		controllerEventEmitter.emit('constructed');

		// Wait half the interval to update the heartbeat
		mock.timers.tick(PING_INTERVAL_MS / 2);

		controllerEventEmitter.emit('heartbeat');

		// Wait for the rest of the interval that would trigger the ping
		mock.timers.tick(PING_INTERVAL_MS / 2);

		// Ping should not have been sent
		assert.strictEqual(sendMock.mock.calls.length, 0);
	});

	it('should handle successful ping/pong', () => {
		controllerEventEmitter.emit('constructed');

		// Wait for the full interval
		mock.timers.tick(PING_INTERVAL_MS);

		// Verify ping was sent
		assert.strictEqual(sendMock.mock.calls.length, 1);
		assert.deepStrictEqual(sendMock.mock.calls[0].arguments, [COMMAND_PING]);

		// Advance time to simulate latency
		mock.timers.tick(20);

		// Emit pong response
		controllerEventEmitter.emit('pong');

		// Verify consecutive timeout count was reset
		const runtimeData = livenessManager.getRuntimeData();
		assert.strictEqual(runtimeData.pingTimeoutConsecutiveCount, 0);

		// Verify heartbeat timestamp was updated
		const newTimestamp = runtimeData.lastHeartbeatTimestamp;
		assert.strictEqual(newTimestamp, PING_INTERVAL_MS + 20);
	});

	it('should keep track of consecutive timeouts, and clear the count on a heartbeat', () => {
		controllerEventEmitter.emit('constructed');

		// Wait for the full interval
		mock.timers.tick(PING_INTERVAL_MS);

		// Verify ping was sent
		assert.strictEqual(sendMock.mock.calls.length, 1);
		assert.deepStrictEqual(sendMock.mock.calls[0].arguments, [COMMAND_PING]);

		// Timeout the ping
		mock.timers.tick(PING_TIMEOUT_MS);

		// Verify consecutive timeout count incremented
		let runtimeData = livenessManager.getRuntimeData();
		assert.strictEqual(runtimeData.pingTimeoutConsecutiveCount, 1);

		// Tick the rest of the interval to next ping
		mock.timers.tick(PING_INTERVAL_MS - PING_TIMEOUT_MS);

		// Verify ping was sent
		assert.strictEqual(sendMock.mock.calls.length, 2);

		// Timeout the ping
		mock.timers.tick(PING_TIMEOUT_MS);

		// Verify consecutive timeout count incremented
		runtimeData = livenessManager.getRuntimeData();
		assert.strictEqual(runtimeData.pingTimeoutConsecutiveCount, 2);

		controllerEventEmitter.emit('heartbeat');

		mock.timers.tick(PING_INTERVAL_MS - PING_TIMEOUT_MS);

		// Shouldn't have called ping due to recent heartbeat
		assert.strictEqual(sendMock.mock.calls.length, 2);

		// Verify consecutive timeout count was reset
		runtimeData = livenessManager.getRuntimeData();
		assert.strictEqual(runtimeData.pingTimeoutConsecutiveCount, 0);
	});

	it('should call restart when consecutive timeout count reaches limit from options', async () => {
		(livenessManager as any).options.consecutiveTimeoutLimit = 2;
		const restartSpy = mock.method(livenessManager as any, 'restartProcess', () => Promise.resolve());

		controllerEventEmitter.emit('constructed');

		// Wait for the full interval
		mock.timers.tick(PING_INTERVAL_MS);

		// Verify ping was sent
		assert.strictEqual(sendMock.mock.calls.length, 1);
		assert.deepStrictEqual(sendMock.mock.calls[0].arguments, [COMMAND_PING]);

		// Timeout the ping
		mock.timers.tick(PING_TIMEOUT_MS);

		// Verify consecutive timeout count incremented
		let runtimeData = livenessManager.getRuntimeData();
		assert.strictEqual(runtimeData.pingTimeoutConsecutiveCount, 1);

		// Wait for ping handler to finish
		await livenessManager.getPendingPing();

		// Tick the rest of the interval to next ping
		mock.timers.tick(PING_INTERVAL_MS - PING_TIMEOUT_MS);

		// Verify ping was sent
		assert.strictEqual(sendMock.mock.calls.length, 2);

		// Timeout the ping
		mock.timers.tick(PING_TIMEOUT_MS);

		// Wait for ping handler to finish
		await livenessManager.getPendingPing();

		// Verify consecutive timeout count incremented
		runtimeData = livenessManager.getRuntimeData();
		assert.strictEqual(runtimeData.pingTimeoutConsecutiveCount, 2);

		// Verify that restart has been called due to reaching consecutive timeout limit
		assert.strictEqual(restartSpy.mock.calls.length, 1);
		assert.deepStrictEqual(restartSpy.mock.calls[0].arguments, ['Too many pings timed out']);

		restartSpy.mock.restore();
	});

	it('should stop the watchdog and not restart when the subprocess exits in stopped state', async () => {
		const restartAppSpy = mock.method(mockController, 'restartApp', () => Promise.resolve());
		mockController.getProcessState = () => 'stopped';

		controllerEventEmitter.emit('constructed');
		mockMessenger.clearReceiver();
		subprocessEventEmitter.emit('exit', null, 'SIGKILL');

		mock.timers.tick(PING_INTERVAL_MS);
		for (let i = 0; i < CONSECUTIVE_TIMEOUT_LIMIT; i++) {
			mock.timers.tick(PING_TIMEOUT_MS);
			await livenessManager.getPendingPing();
			mock.timers.tick(PING_INTERVAL_MS - PING_TIMEOUT_MS);
		}

		assert.strictEqual(sendMock.mock.calls.length, 0);
		assert.strictEqual(restartAppSpy.mock.calls.length, 0);
		restartAppSpy.mock.restore();
	});

	it('should stop the watchdog and not restart when the subprocess exits cleanly with code 0', async () => {
		const restartAppSpy = mock.method(mockController, 'restartApp', () => Promise.resolve());

		controllerEventEmitter.emit('constructed');
		subprocessEventEmitter.emit('exit', 0, null);

		mock.timers.tick(PING_INTERVAL_MS);
		for (let i = 0; i < CONSECUTIVE_TIMEOUT_LIMIT; i++) {
			mock.timers.tick(PING_TIMEOUT_MS);
			await livenessManager.getPendingPing();
			mock.timers.tick(PING_INTERVAL_MS - PING_TIMEOUT_MS);
		}

		assert.strictEqual(sendMock.mock.calls.length, 0);
		assert.strictEqual(restartAppSpy.mock.calls.length, 0);
		restartAppSpy.mock.restore();
	});

	it('should not resurrect a stopped app from a scheduled restart retry', async () => {
		let state: 'ready' | 'stopped' = 'ready';
		mockController.getProcessState = () => state;
		const restartAppSpy = mock.method(mockController, 'restartApp', async () => Promise.reject(new Error('boot failed')));

		await (livenessManager as any).restartProcess('Initial crash');
		assert.strictEqual(restartAppSpy.mock.calls.length, 1);

		state = 'stopped';
		mock.timers.tick(RESTART_ATTEMPT_DELAY_MS);
		await Promise.resolve();

		assert.strictEqual(restartAppSpy.mock.calls.length, 1);
		restartAppSpy.mock.restore();
	});

	it('should stop livenessManager when BaseRuntimeSubprocessController.stopApp is called', async () => {
		const stopSpy = mock.fn();
		const killProcessSpy = mock.fn(async () => true);
		const fakeController = {
			debug: () => undefined,
			state: 'ready',
			livenessManager: { stop: stopSpy },
			killProcess: killProcessSpy,
		};

		await BaseRuntimeSubprocessController.prototype.stopApp.call(fakeController);

		assert.strictEqual(fakeController.state, 'stopped');
		assert.strictEqual(stopSpy.mock.calls.length, 1);
		assert.strictEqual(killProcessSpy.mock.calls.length, 1);
	});

	it('should abort an in-flight restartApp when stopApp is called during killProcess', async () => {
		let resolveKill!: (killed: boolean) => void;
		const stopSpy = mock.fn();
		const setupAppSpy = mock.fn(async () => undefined);
		const killProcessSpy = mock.fn(
			() =>
				new Promise<boolean>((resolve) => {
					resolveKill = resolve;
				}),
		);
		const fakeController = Object.assign(Object.create(BaseRuntimeSubprocessController.prototype), {
			debug: () => undefined,
			state: 'ready',
			stopRequested: false,
			process: { pid: 123 },
			livenessManager: {
				stop: stopSpy,
				getRuntimeData: () => ({}),
			},
			killProcess: killProcessSpy,
			setupApp: setupAppSpy,
			getAppId: () => 'test-app',
			logStorage: { storeEntries: async () => undefined },
		});

		const restartPromise = fakeController.restartApp();
		// stopApp arrives while restartApp is awaiting killProcess
		fakeController.killProcess = mock.fn(async () => false);
		await fakeController.stopApp();
		resolveKill(true);
		await restartPromise;

		assert.strictEqual(fakeController.state, 'stopped');
		assert.strictEqual(setupAppSpy.mock.calls.length, 0);
	});

	it('should stop and kill the replacement process if stopApp is called during setupApp', async () => {
		let resolveSetup!: () => void;
		const stopSpy = mock.fn();
		const killProcessSpy = mock.fn(async () => true);
		const sendRequestSpy = mock.fn(async () => undefined);
		const fakeController = Object.assign(Object.create(BaseRuntimeSubprocessController.prototype), {
			debug: () => undefined,
			state: 'ready',
			stopRequested: false,
			process: { pid: 123 },
			storageItem: { status: 'manually_enabled' },
			livenessManager: {
				stop: stopSpy,
				getRuntimeData: () => ({}),
			},
			killProcess: killProcessSpy,
			setupApp: async () => {
				await new Promise<void>((resolve) => {
					resolveSetup = resolve;
				});
				fakeController.state = 'ready';
			},
			sendRequest: sendRequestSpy,
			getAppId: () => 'test-app',
			logStorage: { storeEntries: async () => undefined },
		});

		const restartPromise = fakeController.restartApp();
		await Promise.resolve();
		await fakeController.stopApp();
		resolveSetup();
		await restartPromise;

		assert.strictEqual(fakeController.state, 'stopped');
		assert.strictEqual(sendRequestSpy.mock.calls.length, 0);
		assert.ok(stopSpy.mock.calls.length >= 2);
		assert.ok(killProcessSpy.mock.calls.length >= 3);
	});
});
