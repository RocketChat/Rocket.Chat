import { Authorization, Settings } from '@rocket.chat/core-services';
import type { IUser } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';

import { FederationMatrix } from './FederationMatrix';

jest.mock('@rocket.chat/core-services', () => ({
	...jest.requireActual('@rocket.chat/core-services'),
	Authorization: { hasPermission: jest.fn() },
	Settings: { get: jest.fn() },
}));

jest.mock('@rocket.chat/federation-sdk', () => ({
	federationSDK: { getConfig: jest.fn() },
	FederationRequestError: class extends Error {},
}));

const mockHasPermission = Authorization.hasPermission as jest.MockedFunction<typeof Authorization.hasPermission>;
const mockSettingsGet = Settings.get as jest.MockedFunction<typeof Settings.get>;
const mockGetConfig = federationSDK.getConfig as jest.MockedFunction<typeof federationSDK.getConfig>;

const user = {
	_id: 'user1',
	username: 'alice',
	roles: ['user'],
	emails: [{ address: 'alice@rc1', verified: true }],
} as IUser;

describe('FederationMatrix', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		mockHasPermission.mockResolvedValue(true);
	});

	describe('canUserAccessFederation', () => {
		it('follows the domain the federation setup applies after the service started', async () => {
			mockSettingsGet.mockResolvedValue(true);
			mockGetConfig.mockReturnValue('');
			const service = new FederationMatrix();

			expect(await service.canUserAccessFederation(user)).toBe(false);

			mockGetConfig.mockReturnValue('rc1');

			expect(await service.canUserAccessFederation(user)).toBe(true);
		});

		it('follows the user domain validation setting after the service started', async () => {
			mockGetConfig.mockReturnValue('other');
			const service = new FederationMatrix();

			mockSettingsGet.mockResolvedValue(true);
			expect(await service.canUserAccessFederation(user)).toBe(false);

			mockSettingsGet.mockResolvedValue(false);
			expect(await service.canUserAccessFederation(user)).toBe(true);
		});
	});
});
