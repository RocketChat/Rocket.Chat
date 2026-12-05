import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent() {
			return undefined;
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async () => undefined },
	api: { broadcast: jest.fn() },
	Message: {},
	Room: {},
	Abac: {},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

const configuration = { domain: 'rc.tld', port: 5269, mucSubdomain: 'conference', tlsCert: '', tlsKey: '', domainAllowList: [] };

const describeUserOf = () => {
	const { delegates } = new XMPPServerService().toCoreConfig(configuration as unknown as XMPPServerConfiguration);
	return delegates?.describeUser;
};

describe('XMPPServerService user vCards (fmn-spiral-6 info-handlers R3)', () => {
	const bob = { _id: 'bob-id', username: 'bob', name: 'Bob Builder' };

	it('describes a local user to a remote user who shares an XMPP direct message with them', async () => {
		const findOneXMPPDirectMessageByUserIdAndRemoteJid = jest.fn(async () => ({ _id: 'dm1' }));
		mockModel('Users', {
			findOneLocalByUsernameIgnoringCase: async (username: string) => (username === 'bob' ? bob : null),
			findOneByUsername: async (username: string) => (username === 'alice@remote.tld' ? { _id: 'alice-id' } : null),
		});
		mockModel('Rooms', { findOneXMPPDirectMessageByUserIdAndRemoteJid });

		await expect(describeUserOf()?.({ localpart: 'bob', requesterJid: 'alice@remote.tld' })).resolves.toEqual({
			fullName: 'Bob Builder',
			nickname: 'bob',
		});
		expect(findOneXMPPDirectMessageByUserIdAndRemoteJid).toHaveBeenCalledWith('bob-id', 'alice@remote.tld', expect.anything());
	});

	it('describes nobody to a remote user without a direct message, or who is unknown, nor a user who does not exist', async () => {
		mockModel('Users', {
			findOneLocalByUsernameIgnoringCase: async (username: string) => (username === 'bob' ? bob : null),
			findOneByUsername: async (username: string) => (username === 'alice@remote.tld' ? { _id: 'alice-id' } : null),
		});
		mockModel('Rooms', { findOneXMPPDirectMessageByUserIdAndRemoteJid: async () => null });
		const describeUser = describeUserOf();

		await expect(describeUser?.({ localpart: 'bob', requesterJid: 'alice@remote.tld' })).resolves.toBeUndefined();
		await expect(describeUser?.({ localpart: 'bob', requesterJid: 'mallory@remote.tld' })).resolves.toBeUndefined();
		await expect(describeUser?.({ localpart: 'nobody', requesterJid: 'alice@remote.tld' })).resolves.toBeUndefined();
	});
});
