import { strict as assert } from 'node:assert';
import { before, describe, it, mock } from 'node:test';

import type { ISetting } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';

const cache = new Map<string, ISetting['value']>();

let syncSettingsWithLicense: () => Promise<void>;

before(async () => {
	mock.module('@rocket.chat/license', {
		exports: {
			License: {
				hasValidLicense: () => true,
				hasModule: () => true,
				onValidateLicense: () => undefined,
				onInvalidateLicense: () => undefined,
				onRemoveLicense: () => undefined,
			},
		},
	});
	mock.module('../../../server/settings', {
		exports: {
			settings: {
				set: (record: ISetting) => {
					cache.set(record._id, record.value);
				},
			},
			SettingsEvents: { on: () => undefined },
		},
	});
	({ syncSettingsWithLicense } = await import('./settings'));
});

describe('syncSettingsWithLicense', () => {
	before(() => {
		const records = [
			{ _id: 'Federation_Service_Enabled', value: true, enterprise: true, invalidValue: false, modules: ['federation'] },
			{ _id: 'Federation_Service_Domain', value: 'rc1', enterprise: true, invalidValue: '', modules: ['federation'] },
		] as ISetting[];

		mockModel('Settings', {
			findEnterpriseSettings: () =>
				(async function* () {
					for (const record of records) {
						// a real cursor yields between documents
						await new Promise((resolve) => setImmediate(resolve));
						yield record;
					}
				})(),
		});
	});

	it('resolves only once every enterprise setting holds its licensed value', async () => {
		await syncSettingsWithLicense();

		assert.equal(cache.get('Federation_Service_Enabled'), true);
		assert.equal(cache.get('Federation_Service_Domain'), 'rc1');
	});
});
