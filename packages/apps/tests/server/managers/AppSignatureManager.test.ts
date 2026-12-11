import * as assert from 'node:assert';
import { generateKeyPairSync } from 'node:crypto';
import { describe, it } from 'node:test';

import type { AppManager } from '../../../src/server/AppManager';
import { AppSignatureManager } from '../../../src/server/managers/AppSignatureManager';
import type { IAppStorageItem } from '../../../src/server/storage';
import { TestData } from '../../test-data/utilities';

const createSignatureManager = (): AppSignatureManager => {
	const { privateKey, publicKey } = generateKeyPairSync('rsa', {
		modulusLength: 2048,
		privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
		publicKeyEncoding: { type: 'spki', format: 'pem' },
	});

	const federationBridge = {
		getPrivateKey: () => Promise.resolve(privateKey),
		getPublicKey: () => Promise.resolve(publicKey),
	};

	const manager = { getBridges: () => ({ getInternalFederationBridge: () => federationBridge }) } as unknown as AppManager;

	return new AppSignatureManager(manager);
};

describe('AppSignatureManager', () => {
	it('keeps a signed app valid after the admin changes which of its logs are stored', async () => {
		const signatureManager = createSignatureManager();
		const app: IAppStorageItem = TestData.getAppStorageItem();
		app.signature = await signatureManager.signApp(app);

		app.logStoragePolicy = 'none';
		await signatureManager.verifySignedApp(app);
	});

	it('rejects a signed app whose manifest changed', async () => {
		const signatureManager = createSignatureManager();
		const app: IAppStorageItem = TestData.getAppStorageItem();
		app.signature = await signatureManager.signApp(app);

		app.info = { ...app.info, version: `${app.info.version}-changed` };

		await assert.rejects(signatureManager.verifySignedApp(app), /Invalid checksum/);
	});
});
