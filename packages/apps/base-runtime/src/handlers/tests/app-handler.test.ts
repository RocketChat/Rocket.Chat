import * as assert from 'node:assert';
import { after, beforeEach, describe, it } from 'node:test';

import { JsonRpcError, METHOD_NOT_FOUND, SERVER_ERROR } from '@rocket.chat/apps/protocol/dist/framing/jsonrpc';

import { AppObjectRegistry } from '../../AppObjectRegistry';
import handleApp from '../app/handler';
import { createMockApp, createMockRequest } from './helpers/mod';

/**
 * `JsonRpcError` is not an `Error` subclass, so the catch in `handleApp` has to test for
 * it on its own. This pins the code that reaches the host: `AppListenerManager` and
 * `AppVideoConfProvider` branch on `-32601`, and a payload that fell through to
 * `SERVER_ERROR` would break that contract silently.
 */
describe('handlers > app', () => {
	beforeEach(() => {
		AppObjectRegistry.clear();
		AppObjectRegistry.set('app', createMockApp());
	});

	after(() => {
		AppObjectRegistry.clear();
	});

	it('should log that a listener ran without logging the value it returned', async () => {
		const sentinel = 'SENTINEL-message-text';
		const app = createMockApp();
		Object.assign(app, { executePreMessageSentModify: () => Promise.resolve({ id: 'msg', text: sentinel }) });
		AppObjectRegistry.set('app', app);

		const request = createMockRequest({ method: 'app:executePreMessageSentModify', params: [{ id: 'msg', text: sentinel }] });
		const result = await handleApp(request);

		assert.deepStrictEqual(result, { id: 'msg', text: sentinel });

		const logged = JSON.stringify(request.context.logger.getEntries());
		assert.ok(!logged.includes(sentinel), 'the returned message is not logged');
		assert.match(logged, /'executePreMessageSentModify' was successfully called/);
	});

	it('should log that a call failed without logging the params it rejected', async () => {
		const sentinel = 'SENTINEL-file-name';
		const app = createMockApp();
		Object.assign(app, { executePreFileUpload: () => Promise.resolve() });
		AppObjectRegistry.set('app', app);

		const request = createMockRequest({ method: 'app:executePreFileUpload', params: [{ file: { name: sentinel }, path: '/tmp/file' }] });
		const result = await handleApp(request);

		assert.ok(result instanceof JsonRpcError);

		const logged = JSON.stringify(request.context.logger.getEntries());
		assert.ok(!logged.includes(sentinel), 'the rejected params are not logged');
		assert.match(logged, /'executePreFileUpload' was unsuccessful/);
		assert.match(logged, /Invalid params/);
	});

	it('should answer an unknown app method with METHOD_NOT_FOUND', async () => {
		const result = await handleApp(createMockRequest({ method: 'app:thisMethodDoesNotExist', params: [] }));

		assert.ok(result instanceof JsonRpcError);
		assert.strictEqual(result.code, METHOD_NOT_FOUND);
		assert.notStrictEqual(result.code, SERVER_ERROR);
		assert.match(result.message, /thisMethodDoesNotExist/);
	});
});
