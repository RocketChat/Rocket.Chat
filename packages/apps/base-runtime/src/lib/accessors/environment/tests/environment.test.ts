import * as assert from 'node:assert';
import { describe, it } from 'node:test';

import { createHostClient } from '../../../host';
import { createRecordingSender } from '../../tests/helpers/parityHarness';
import { EnvironmentalVariableRead } from '../EnvironmentalVariableRead';
import { ServerSettingRead } from '../ServerSettingRead';
import { ServerSettingsModify } from '../ServerSettingsModify';
import { ServerSettingUpdater } from '../ServerSettingUpdater';

const setup = (responses = {}) => {
	const rec = createRecordingSender(responses);
	return { rec, senderFn: rec.sender };
};

describe('Environment accessors (base-runtime)', () => {
	describe('ServerSettingRead', () => {
		it('getValueById returns the value when set', async () => {
			const { senderFn } = setup({ 'serverSetting.getOneById': { value: 'v', packageValue: 'pv' } });
			assert.strictEqual(await new ServerSettingRead(createHostClient(senderFn)).getValueById('s1'), 'v');
		});

		it('getValueById falls back to packageValue when value is null', async () => {
			const nullVal = setup({ 'serverSetting.getOneById': { value: null, packageValue: 'pv' } });
			assert.strictEqual(await new ServerSettingRead(createHostClient(nullVal.senderFn)).getValueById('s1'), 'pv');
		});

		it('getValueById falls back to packageValue when value is undefined', async () => {
			const undefinedVal = setup({ 'serverSetting.getOneById': { value: undefined, packageValue: 'pv' } });
			assert.strictEqual(await new ServerSettingRead(createHostClient(undefinedVal.senderFn)).getValueById('s1'), 'pv');
		});

		it('getValueById throws when the setting is not found', async () => {
			const { senderFn } = setup({ 'serverSetting.getOneById': undefined });
			await assert.rejects(() => new ServerSettingRead(createHostClient(senderFn)).getValueById('missing'), /No Server Setting found/);
		});

		it('getAll throws (not implemented), matching the host accessor', () => {
			const { senderFn } = setup();
			assert.throws(() => new ServerSettingRead(createHostClient(senderFn)).getAll(), /Method not implemented/);
		});

		it('getOneById and isReadableById send the id', async () => {
			const { rec, senderFn } = setup();
			const read = new ServerSettingRead(createHostClient(senderFn));
			await read.getOneById('s1');
			await read.isReadableById('s1');
			assert.deepStrictEqual(rec.emitted(), [
				{ method: 'serverSetting.getOneById', params: { id: 's1' } },
				{ method: 'serverSetting.isReadableById', params: { id: 's1' } },
			]);
		});
	});

	describe('EnvironmentalVariableRead', () => {
		it('sends each method with the variable name', async () => {
			const { rec, senderFn } = setup();
			const env = new EnvironmentalVariableRead(createHostClient(senderFn));
			await env.getValueByName('X');
			await env.isReadable('X');
			await env.isSet('X');
			assert.deepStrictEqual(rec.emitted(), [
				{ method: 'environmentalVariable.getValueByName', params: { envVarName: 'X' } },
				{ method: 'environmentalVariable.isReadable', params: { envVarName: 'X' } },
				{ method: 'environmentalVariable.isSet', params: { envVarName: 'X' } },
			]);
		});
	});

	describe('ServerSettingUpdater', () => {
		it('incrementValue defaults the amount to 1', async () => {
			const { rec, senderFn } = setup();
			await new ServerSettingUpdater(createHostClient(senderFn)).incrementValue('s1');
			assert.deepStrictEqual(rec.emitted()[0], {
				method: 'serverSetting.incrementValue',
				params: { id: 's1', value: 1 },
			});
		});
	});

	describe('ServerSettingsModify', () => {
		it('modifySetting maps to serverSetting.updateOne and incrementValue defaults to 1', async () => {
			const { rec, senderFn } = setup();
			const modify = new ServerSettingsModify(createHostClient(senderFn));
			await modify.modifySetting({ id: 's1' } as any);
			await modify.incrementValue('s1');
			assert.deepStrictEqual(rec.emitted(), [
				{ method: 'serverSetting.updateOne', params: { setting: { id: 's1' } } },
				{ method: 'serverSetting.incrementValue', params: { id: 's1', value: 1 } },
			]);
		});
	});
});
