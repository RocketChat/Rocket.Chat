import crypto from 'node:crypto';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

import { expect } from 'chai';

const rootUrl = 'http://127.0.0.1:9632';
const mongoUrl = 'mongodb://mongo:27017/rocketchat?replicaSet=rs0';
const expectedFingerprint = crypto.createHash('sha256').update(`${rootUrl}${mongoUrl}`).digest('base64');

let storedFingerprint: string | undefined;
const updates: Array<[string, unknown]> = [];

let verifyFingerPrint: typeof import('./misc').verifyFingerPrint;

describe('verifyFingerPrint', { concurrency: false }, () => {
	before(async () => {
		process.env.MONGO_URL = mongoUrl;
		Object.assign(globalThis, { __meteor_runtime_config__: { ROOT_URL: rootUrl } });

		mock.module('.', {
			exports: {
				settings: { get: () => undefined },
				settingsRegistry: { add: async () => undefined },
			},
		});
		mock.module('@rocket.chat/logger', {
			exports: {
				Logger: class {
					info() {}

					warn() {}
				},
			},
		});
		mock.module('@rocket.chat/models', {
			exports: {
				Settings: {
					getValueById: async () => storedFingerprint,
					updateValueById: async (id: string, value: unknown) => {
						updates.push([id, value]);
					},
				},
			},
		});
		mock.module('./lib/auditedSettingUpdates', {
			exports: {
				updateAuditedBySystem:
					() =>
					async (fn: (...args: unknown[]) => unknown, ...args: unknown[]) =>
						fn(...args),
			},
		});
		mock.module('../lib/notifyListener', {
			exports: { notifyOnSettingChangedById: async () => undefined },
		});

		({ verifyFingerPrint } = await import('./misc'));
	});

	after(() => mock.restoreAll());

	beforeEach(() => {
		updates.length = 0;
	});

	it('uses ROOT_URL when Site_Url is not registered yet on first boot', async () => {
		storedFingerprint = undefined;

		await verifyFingerPrint(false);

		expect(updates).to.deep.equal([
			['Deployment_FingerPrint_Hash', expectedFingerprint],
			['Deployment_FingerPrint_Verified', true],
		]);
	});

	it('does not flag a change on the first restart', async () => {
		storedFingerprint = expectedFingerprint;

		await verifyFingerPrint(false);

		expect(updates).to.deep.equal([]);
	});
});
