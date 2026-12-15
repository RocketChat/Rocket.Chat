import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { AppsEngineException } from '@rocket.chat/apps-engine/definition/exceptions';
import { ErrorCode } from '@rocket.chat/apps/protocol/dist/framing/errors';

import type { AppManager } from '../../src/server/AppManager';
import { ProxiedApp } from '../../src/server/ProxiedApp';
import type { IRuntimeController } from '../../src/server/runtime/IRuntimeController';
import type { IAppStorageItem } from '../../src/server/storage';

const proxiedAppRejecting = (rejection: unknown): ProxiedApp => {
	const runtime = {
		on() {},
		sendRequest: () => Promise.reject(rejection),
	} as unknown as IRuntimeController;

	return new ProxiedApp({} as AppManager, {} as IAppStorageItem, runtime);
};

describe('ProxiedApp.call', () => {
	it('raises an Apps-Engine exception with the message when the app answers APPS_ENGINE_EXCEPTION', async () => {
		const app = proxiedAppRejecting({ code: ErrorCode.APPS_ENGINE_EXCEPTION, message: 'blocked by the app' });

		await assert.rejects(
			() => app.call('executePreMessageSentPrevent'),
			(error: unknown) => error instanceof AppsEngineException && error.message === 'blocked by the app',
		);
	});

	it('rethrows the error when the app answers METHOD_NOT_FOUND', async () => {
		const notFound = { code: ErrorCode.METHOD_NOT_FOUND, message: 'Method not found' };
		const app = proxiedAppRejecting(notFound);

		await assert.rejects(
			() => app.call('executePostMessageSent'),
			(error: unknown) => error === notFound,
		);
	});
});
