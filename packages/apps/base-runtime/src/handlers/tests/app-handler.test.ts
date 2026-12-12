import * as assert from 'node:assert';
import { after, beforeEach, describe, it } from 'node:test';

import { AppObjectRegistry } from '../../AppObjectRegistry';
import { JsonRpcError, METHOD_NOT_FOUND, SERVER_ERROR } from '../../lib/jsonrpc';
import handleConstructApp, { setSandboxGlobals, setSandboxRequire } from '../app/construct';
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

	it('should answer an unknown app method with METHOD_NOT_FOUND', async () => {
		const result = await handleApp(createMockRequest({ method: 'app:thisMethodDoesNotExist', params: [] }));

		assert.ok(result instanceof JsonRpcError);
		assert.strictEqual(result.code, METHOD_NOT_FOUND);
		assert.notStrictEqual(result.code, SERVER_ERROR);
		assert.match(result.message, /thisMethodDoesNotExist/);
	});

	it('should isolate constructed app code from host globals via node:vm', async () => {
		setSandboxGlobals({});
		setSandboxRequire(() => ({}));

		const code = `
			exports.ProbeApp = class ProbeApp {
				getName() { return 'probe'; }
				getNameSlug() { return 'probe'; }
				getVersion() { return '1.0.0'; }
				getID() { return 'probe-id'; }
				getDescription() { return 'probe'; }
				getRequiredApiVersion() { return '1.0.0'; }
				probe() {
					return {
						typeofProcess: typeof process,
						typeofGlobal: typeof global,
						globalThisProcess: typeof globalThis.process,
						fnThisProcess: typeof Function('return this')().process,
						evalThisProcess: typeof (0, eval)('this').process,
						typeofFetch: typeof fetch,
						moduleRealmMatchesVm: module.constructor.constructor('return this')() === globalThis,
						requireRealmMatchesVm: require.constructor('return this')() === globalThis,
					};
				}
			};
		`;

		await handleConstructApp(
			createMockRequest({
				method: 'app:construct',
				params: [
					{
						info: { id: 'probe-id', classFile: 'ProbeApp.js' },
						files: { 'ProbeApp.js': code },
					},
				],
			}),
		);

		const app = AppObjectRegistry.get<{ probe(): Record<string, unknown> }>('app');
		assert.deepStrictEqual(
			{ ...app?.probe() },
			{
				typeofProcess: 'undefined',
				typeofGlobal: 'undefined',
				globalThisProcess: 'undefined',
				fnThisProcess: 'undefined',
				evalThisProcess: 'undefined',
				typeofFetch: 'undefined',
				moduleRealmMatchesVm: true,
				requireRealmMatchesVm: true,
			},
		);
	});
});
