import { LocalBroker, ServiceClass, api } from '@rocket.chat/core-services';
import type { ISettingsService } from '@rocket.chat/core-services';
import type { SettingValue } from '@rocket.chat/core-typings';

import { FederationMatrix } from './FederationMatrix';

jest.mock('@rocket.chat/federation-sdk', () => ({ federationSDK: {} }));

class SettingsService extends ServiceClass implements Pick<ISettingsService, 'get'> {
	protected name = 'settings';

	allowList = '';

	async get<T extends SettingValue>(settingId: string): Promise<T> {
		const values: Record<string, SettingValue> = {
			Federation_Service_Domain: 'local.test',
			Federation_Service_Allow_List: this.allowList,
		};
		return values[settingId] as T;
	}
}

const settings = new SettingsService();
const federation = new FederationMatrix();

describe('FederationMatrix.findUsersFromDisallowedDomains', () => {
	beforeAll(async () => {
		api.setBroker(new LocalBroker());
		api.registerService(settings);
		await federation.started();
	});

	beforeEach(() => {
		settings.allowList = 'domain-a.com';
	});

	it('finds the users whose domain is not on the list', async () => {
		await expect(federation.findUsersFromDisallowedDomains(['@a:domain-a.com', '@b:domain-b.com', 'local'])).resolves.toEqual([
			'@b:domain-b.com',
		]);
	});

	it('allows every domain when the list is empty', async () => {
		settings.allowList = '';

		await expect(federation.findUsersFromDisallowedDomains(['@b:domain-b.com'])).resolves.toEqual([]);
	});

	it('ignores case and surrounding spaces', async () => {
		settings.allowList = ' Domain-A.com , other.org';

		await expect(federation.findUsersFromDisallowedDomains(['@a:DOMAIN-a.com'])).resolves.toEqual([]);
	});

	it('does not treat a subdomain as its parent', async () => {
		await expect(federation.findUsersFromDisallowedDomains(['@a:sub.domain-a.com'])).resolves.toEqual(['@a:sub.domain-a.com']);
	});

	it('allows this server without it being on the list', async () => {
		await expect(federation.findUsersFromDisallowedDomains(['@bob:local.test'])).resolves.toEqual([]);
	});

	it('follows a changed list at once', async () => {
		await federation.findUsersFromDisallowedDomains(['@b:domain-b.com']);
		settings.allowList = 'domain-b.com';

		await expect(federation.findUsersFromDisallowedDomains(['@b:domain-b.com'])).resolves.toEqual([]);
	});
});
