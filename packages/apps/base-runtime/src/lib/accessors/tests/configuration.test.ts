import * as assert from 'node:assert';
import { after, beforeEach, describe, it, mock } from 'node:test';

import type { IApi } from '@rocket.chat/apps-engine/definition/api';

import { AppObjectRegistry } from '../../../AppObjectRegistry';
import { AppAccessors } from '../mod';

// The senderFn echoes the request as the SuccessObject `result`, so a bridge call resolves to the
// `{ method, params }` descriptor and the recorded spy shows exactly what was sent.
const senderFn = (r: any) =>
	Promise.resolve({
		id: 'test',
		jsonrpc: '2.0' as const,
		result: r,
		serialize() {
			return JSON.stringify(this);
		},
	});

describe('ConfigurationExtend/Modify + app settings (base-runtime, via the appResource domain)', () => {
	beforeEach(() => {
		AppObjectRegistry.clear();
		AppObjectRegistry.set('id', 'deno-test');
		if (!AppObjectRegistry.has('apiEndpoints')) {
			AppObjectRegistry.set('apiEndpoints', []);
		}
	});

	after(() => {
		AppObjectRegistry.clear();
	});

	it('provideSlashCommand stashes the instance and sends appResource.provideSlashCommand', async () => {
		const spy = mock.fn(senderFn);
		const configExtend = new AppAccessors(spy).getConfigurationExtend();

		const command = { command: 'my-cmd', executor() {} } as any;
		await configExtend.slashCommands.provideSlashCommand(command);

		assert.strictEqual(AppObjectRegistry.get('slashcommand:my-cmd'), command);
		assert.strictEqual((spy.mock.calls[0].arguments[0] as any).method, 'appResource.provideSlashCommand');
		assert.strictEqual((spy.mock.calls[0].arguments[0] as any).params.command, command);
	});

	it('registerProcessors stashes each processor and sends appResource.registerProcessors', async () => {
		const spy = mock.fn(senderFn);
		const configExtend = new AppAccessors(spy).getConfigurationExtend();

		await configExtend.scheduler.registerProcessors([{ id: 'p1' } as any, { id: 'p2' } as any]);

		assert.ok(AppObjectRegistry.get('scheduler:p1'));
		assert.ok(AppObjectRegistry.get('scheduler:p2'));
		assert.deepStrictEqual(spy.mock.calls[0].arguments, [
			{ method: 'appResource.registerProcessors', params: { processors: [{ id: 'p1' }, { id: 'p2' }] } },
		]);
	});

	it('provideApi stashes endpoints, sends appResource.provideApi, and then appResource.listApis', async () => {
		const spy = mock.fn(senderFn);
		const configExtend = new AppAccessors(spy).getConfigurationExtend();

		const api = { endpoints: [{ path: 'hello', get() {} }] } as unknown as IApi;
		await configExtend.api.provideApi(api);

		assert.ok(AppObjectRegistry.get('api:hello'));
		assert.strictEqual((spy.mock.calls[0].arguments[0] as any).method, 'appResource.provideApi');
		// _availableMethods is computed locally before sending
		assert.deepStrictEqual((spy.mock.calls[0].arguments[0] as any).params.api.endpoints[0]._availableMethods, ['get']);
		assert.deepStrictEqual(spy.mock.calls[1].arguments[0], { method: 'appResource.listApis', params: {} });
	});

	it('registerButton / provideSetting / externalComponents route to their appResource procedures', async () => {
		const spy = mock.fn(senderFn);
		const configExtend = new AppAccessors(spy).getConfigurationExtend();

		await configExtend.ui.registerButton({ actionId: 'b1' } as any);
		await configExtend.settings.provideSetting({ id: 's1' } as any);
		await configExtend.externalComponents.register({ name: 'c1' } as any);

		assert.deepStrictEqual(
			spy.mock.calls.map((c) => (c.arguments[0] as any).method),
			['appResource.registerActionButton', 'appResource.provideSetting', 'appResource.registerExternalComponent'],
		);
	});

	it('ConfigurationModify.slashCommands maps to the modify/enable/disable procedures', async () => {
		const spy = mock.fn(senderFn);
		const configModify = new AppAccessors(spy).getConfigurationModify();

		await configModify.slashCommands.modifySlashCommand({ command: 'c', executor() {} } as any);
		await configModify.slashCommands.enableSlashCommand('c');
		await configModify.slashCommands.disableSlashCommand('c');

		assert.deepStrictEqual(
			spy.mock.calls.map((c) => (c.arguments[0] as any).method),
			['appResource.modifySlashCommand', 'appResource.enableSlashCommand', 'appResource.disableSlashCommand'],
		);
	});

	it('app-settings read/update go through the appResource domain', async () => {
		const spy = mock.fn(senderFn);
		const accessors = new AppAccessors(spy);

		accessors.getEnvironmentRead().getSettings().getById('s1');
		await accessors.getEnvironmentWrite().getSettings().updateValue('s1', 'v');

		assert.deepStrictEqual(spy.mock.calls[0].arguments, [{ method: 'appResource.getSettingById', params: { id: 's1' } }]);
		assert.deepStrictEqual(spy.mock.calls[1].arguments, [{ method: 'appResource.updateSettingValue', params: { id: 's1', value: 'v' } }]);
	});
});
