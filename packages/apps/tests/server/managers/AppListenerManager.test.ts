import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { AppInterface } from '@rocket.chat/apps-engine/definition/metadata';

import type { AppManager } from '../../../src/server/AppManager';
import { AppListenerManager } from '../../../src/server/managers';
import type { ProxiedApp } from '../../../src/server/ProxiedApp';

describe('AppListenerManager', () => {
	const mockApp = {
		getID() {
			return 'testing';
		},
		getImplementationList() {
			return {
				[AppInterface.IPostMessageSent]: true,
			} as { [inte: string]: boolean };
		},
	} as ProxiedApp;

	const mockManager = {
		getOneById(appId: string) {
			return mockApp;
		},
	} as AppManager;

	it('basicAppListenerManager', () => {
		assert.doesNotThrow(() => new AppListenerManager(mockManager));

		const alm = new AppListenerManager(mockManager);

		assert.strictEqual(alm.getListeners(AppInterface.IPostMessageSent).length, 0);
		assert.doesNotThrow(() => alm.registerListeners(mockApp));
		assert.strictEqual(alm.getListeners(AppInterface.IPostMessageSent).length, 1);
	});

	describe('UiKit interactions', () => {
		const call = async (data: Record<string, unknown>) => {
			const calls: { method: string; args: unknown[] }[] = [];
			const app = {
				getID: () => 'testing',
				getImplementationList: () => ({}),
				async call(method: string, ...args: unknown[]) {
					calls.push({ method, args });
					return { success: true };
				},
			} as unknown as ProxiedApp;
			const manager = { getOneById: () => app } as unknown as AppManager;

			await new AppListenerManager(manager).executeListener(AppInterface.IUIKitInteractionHandler, {
				appId: 'testing',
				user: {},
				triggerId: 'trigger',
				actionId: 'action',
				...data,
			} as never);

			return calls[0];
		};

		it('hands the trigger id of a closed view to the app, so its answer is accepted by the client', async () => {
			const { method, args } = await call({ type: 'viewClosed', payload: { view: { id: 'view' }, isCleared: false } });

			assert.strictEqual(method, 'executeViewClosedHandler');
			assert.strictEqual((args[0] as { triggerId: string }).triggerId, 'trigger');
		});

		it('hands the thread of a block action to the app', async () => {
			const { args } = await call({ type: 'blockAction', tmid: 'thread', payload: { value: 'v', blockId: 'b' } });

			assert.strictEqual((args[0] as { threadId: string }).threadId, 'thread');
		});
	});
});
