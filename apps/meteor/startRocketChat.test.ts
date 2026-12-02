import { strict as assert } from 'node:assert';
import { before, describe, it, mock } from 'node:test';

const calls: string[] = [];

const record = (name: string) => async () => {
	calls.push(name);
};

let startRocketChat: () => Promise<void>;

before(async () => {
	mock.module('./ee/server', { exports: { registerEEBroker: record('registerEEBroker') } });
	mock.module('./ee/server/lib/abac/discussionEnforcementOverride', {
		exports: { restoreDiscussionEnabledWithoutLicense: record('restoreDiscussionEnabledWithoutLicense') },
	});
	mock.module('./ee/server/lib/license/enforceFipsLicense', { exports: { enforceFipsLicense: () => calls.push('enforceFipsLicense') } });
	mock.module('./ee/server/lib/license/startup', { exports: { startLicense: record('startLicense') } });
	mock.module('./ee/server/lib/saml/serviceProviders', {
		exports: { unloadSamlServiceProvidersWithoutLicense: record('unloadSamlServiceProvidersWithoutLicense') },
	});
	mock.module('./ee/server/settings/settings', { exports: { syncSettingsWithLicense: record('syncSettingsWithLicense') } });
	mock.module('./ee/server/startup/federation', { exports: { startFederationService: record('startFederationService') } });
	({ startRocketChat } = await import('./startRocketChat'));
});

describe('startRocketChat', () => {
	it('syncs the licensed settings after the license starts and before the services that read them', async () => {
		await startRocketChat();

		const syncedAt = calls.indexOf('syncSettingsWithLicense');
		assert.notEqual(syncedAt, -1);
		assert.ok(syncedAt > calls.indexOf('startLicense'));
		assert.ok(syncedAt < calls.indexOf('startFederationService'));
	});
});
