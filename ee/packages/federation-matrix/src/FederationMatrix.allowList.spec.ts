import { LocalBroker, ServiceClass, api } from '@rocket.chat/core-services';
import type { ISettingsService } from '@rocket.chat/core-services';
import type { IRoomNativeFederated, IUser, SettingValue } from '@rocket.chat/core-typings';
import { federationSDK } from '@rocket.chat/federation-sdk';
import { mockModel } from '@rocket.chat/models/testing';

import { FederationMatrix } from './FederationMatrix';

jest.mock('@rocket.chat/federation-sdk', () => {
	const schema = { parse: (value: string) => value };

	return {
		FederationValidationError: class extends Error {},
		userIdSchema: schema,
		roomIdSchema: schema,
		federationSDK: { createDirectMessage: jest.fn(), inviteUserToRoom: jest.fn() },
	};
});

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

beforeAll(async () => {
	api.setBroker(new LocalBroker());
	api.registerService(settings);
	await federation.started();
});

beforeEach(() => {
	jest.clearAllMocks();
	settings.allowList = 'domain-a.com';
});

describe('FederationMatrix.findUsersFromDisallowedDomains', () => {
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

describe('FederationMatrix.inviteUsersToRoom', () => {
	const room = { _id: 'r1', federation: { mrid: '!room:local.test' } } as IRoomNativeFederated;
	const inviter = { _id: 'u1', username: 'bob' } as IUser;

	it('sends no invite at all when one of the users is from a disallowed domain', async () => {
		await expect(federation.inviteUsersToRoom(room, ['alice', '@a:domain-a.com', '@b:domain-b.com'], inviter)).rejects.toMatchObject({
			error: 'error-federation-domain-not-allowed',
		});
		expect(federationSDK.inviteUserToRoom).not.toHaveBeenCalled();
	});

	it('invites local users and users from allowed domains', async () => {
		await federation.inviteUsersToRoom(room, ['alice', '@a:domain-a.com'], inviter);

		expect(federationSDK.inviteUserToRoom).toHaveBeenCalledTimes(2);
		expect(federationSDK.inviteUserToRoom).toHaveBeenCalledWith('@alice:local.test', '!room:local.test', '@bob:local.test');
		expect(federationSDK.inviteUserToRoom).toHaveBeenCalledWith('@a:domain-a.com', '!room:local.test', '@bob:local.test');
	});

	it('does not refuse an invite that came from a remote user', async () => {
		const remoteInviter = {
			_id: 'u2',
			username: '@b:domain-b.com',
			federated: true,
			federation: { version: 1, mui: '@b:domain-b.com', origin: 'domain-b.com' },
		} as IUser;

		await expect(federation.inviteUsersToRoom(room, ['alice', '@c:domain-b.com'], remoteInviter)).resolves.toBeUndefined();
	});
});

describe('FederationMatrix.createDirectMessageRoom', () => {
	it('creates nothing when a member is from a disallowed domain', async () => {
		mockModel('Users', { findOneById: jest.fn().mockResolvedValue({ username: 'bob' }) });

		await expect(federation.createDirectMessageRoom(['bob', '@b:domain-b.com'], 'u1')).rejects.toMatchObject({
			error: 'error-federation-domain-not-allowed',
		});
		expect(federationSDK.createDirectMessage).not.toHaveBeenCalled();
	});
});
