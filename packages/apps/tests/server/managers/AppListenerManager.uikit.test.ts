import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import type { IVisitor } from '@rocket.chat/apps-engine/definition/livechat';
import { AppInterface, AppMethod } from '@rocket.chat/apps-engine/definition/metadata';
import type { IUIKitModalResponse, IUIKitSurface, IUIKitViewCloseIncomingInteraction } from '@rocket.chat/apps-engine/definition/uikit';
import {
	UIKitIncomingInteractionType,
	UIKitSurfaceType,
	UIKitViewCloseInteractionContext,
} from '@rocket.chat/apps-engine/definition/uikit';
import type { IUIKitLivechatViewCloseIncomingInteraction } from '@rocket.chat/apps-engine/definition/uikit/livechat';
import { UIKitLivechatViewCloseInteractionContext } from '@rocket.chat/apps-engine/definition/uikit/livechat';
import type { IUser } from '@rocket.chat/apps-engine/definition/users';

import type { AppManager } from '../../../src/server/AppManager';
import type { ProxiedApp } from '../../../src/server/ProxiedApp';
import { AppListenerManager } from '../../../src/server/managers';
import { JSONRPC_METHOD_NOT_FOUND } from '../../../src/server/runtime/base/BaseRuntimeSubprocessController';

type AppMethodHandlers = Record<string, (...args: any[]) => unknown>;

function mockApp(id: string, handlers: AppMethodHandlers): ProxiedApp {
	return {
		getID() {
			return id;
		},
		getImplementationList() {
			return {
				[AppInterface.IUIKitInteractionHandler]: true,
				[AppInterface.IUIKitLivechatInteractionHandler]: true,
			} as { [inte: string]: boolean };
		},
		async call(method: string, ...args: unknown[]) {
			if (!(method in handlers)) {
				throw Object.assign(new Error(`Method not found: ${method}`), { code: JSONRPC_METHOD_NOT_FOUND });
			}

			return handlers[method](...args);
		},
	} as unknown as ProxiedApp;
}

function listenerManagerFor(app: ProxiedApp): AppListenerManager {
	const manager = {
		getOneById(appId: string) {
			return appId === app.getID() ? app : undefined;
		},
	} as AppManager;

	const listenerManager = new AppListenerManager(manager);
	listenerManager.registerListeners(app);

	return listenerManager;
}

const view: IUIKitSurface = {
	appId: 'testing',
	id: 'closed-view',
	type: UIKitSurfaceType.MODAL,
	title: { type: 'plain_text', text: 'Closed view' },
	blocks: [],
	notifyOnClose: true,
};

const nextView = {
	title: { type: 'plain_text', text: 'Next view' },
	blocks: [],
};

const user = { id: 'user-id', username: 'user' } as IUser;
const visitor = { id: 'visitor-id', username: 'visitor' } as unknown as IVisitor;

describe('AppListenerManager UiKit viewClosed', () => {
	it('passes the triggerId to executeViewClosedHandler so the app can answer with a modal', async () => {
		let received: IUIKitViewCloseIncomingInteraction | undefined;

		const app = mockApp('testing', {
			[AppMethod.UIKIT_VIEW_CLOSE]: (interactionData: IUIKitViewCloseIncomingInteraction) => {
				received = interactionData;

				return new UIKitViewCloseInteractionContext(interactionData).getInteractionResponder().openModalViewResponse(nextView);
			},
		});

		const result = (await listenerManagerFor(app).executeListener(AppInterface.IUIKitInteractionHandler, {
			type: 'viewClosed',
			appId: 'testing',
			triggerId: 'close-trigger-id',
			user,
			payload: { view, isCleared: false },
		} as never)) as IUIKitModalResponse;

		assert.strictEqual(received?.triggerId, 'close-trigger-id');
		assert.strictEqual(result.type, 'modal.open');
		assert.strictEqual(result.triggerId, 'close-trigger-id');
	});

	it('passes the triggerId to the livechat viewClosed handler so the app can answer with a modal', async () => {
		let received: IUIKitLivechatViewCloseIncomingInteraction | undefined;

		const app = mockApp('testing', {
			[AppMethod.UIKIT_LIVECHAT_VIEW_CLOSE]: (interactionData: IUIKitLivechatViewCloseIncomingInteraction) => {
				received = interactionData;

				return new UIKitLivechatViewCloseInteractionContext(interactionData).getInteractionResponder().openModalViewResponse(nextView);
			},
		});

		const result = (await listenerManagerFor(app).executeListener(AppInterface.IUIKitLivechatInteractionHandler, {
			type: UIKitIncomingInteractionType.VIEW_CLOSED,
			appId: 'testing',
			triggerId: 'livechat-close-trigger-id',
			visitor,
			payload: { view, isCleared: true },
		} as never)) as IUIKitModalResponse;

		assert.strictEqual(received?.triggerId, 'livechat-close-trigger-id');
		assert.strictEqual(result.type, 'modal.open');
		assert.strictEqual(result.triggerId, 'livechat-close-trigger-id');
	});
});
