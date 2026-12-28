import * as assert from 'node:assert/strict';
import { it } from 'node:test';

import { AppInterface, AppMethod } from '@rocket.chat/apps-engine/definition/metadata';

import type { AppManager } from '../../../src/server/AppManager';
import { AppListenerManager } from '../../../src/server/managers/AppListenerManager';
import { AppPermissionManager } from '../../../src/server/managers/AppPermissionManager';
import type { ProxiedApp } from '../../../src/server/ProxiedApp';

it('only delivers livechat invalidations to listeners with livechat-status.read', async (t) => {
	const event = AppInterface.IPostLivechatAvailabilityChanged;
	const calls: unknown[][] = [];
	const app = (id: string) =>
		({
			getID: () => id,
			getImplementationList: () => ({ [event]: true }),
			call: async (...args: unknown[]) => calls.push([id, ...args]),
		}) as unknown as ProxiedApp;
	const listeners = new AppListenerManager({ getOneById: app } as unknown as AppManager);
	t.mock.method(AppPermissionManager, 'hasPermission', (id: string, permission: { name: string }) => {
		assert.equal(permission.name, 'livechat-status.read');
		return id === 'allowed' ? permission : undefined;
	});
	listeners.registerListeners(app('denied'));
	listeners.registerListeners(app('allowed'));

	const context = { reason: 'agent-status' as const, departmentIds: ['support'] };
	await listeners.executeListener(event, context);
	assert.deepEqual(calls, [['allowed', AppMethod.EXECUTE_POST_LIVECHAT_AVAILABILITY_CHANGED, context]]);
});
