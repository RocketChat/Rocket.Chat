import { UserStatus } from '@rocket.chat/core-typings';
import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent() {
			return undefined;
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async () => undefined },
	api: { broadcast: jest.fn() },
	Abac: {},
	Message: {},
	Room: {},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

const alice = { _id: 'u-alice', username: 'alice', status: UserStatus.BUSY };
const ana = { _id: 'u-ana', username: 'ana@prosody.test', xmppFederation: { version: 1 } };

type Internals = {
	server: { domain: string; sendPresence: jest.Mock; sendSubscription: jest.Mock };
	presenceEnabled: boolean;
	onPresenceProbe(event: { from: string; to: string }): Promise<void>;
	onSubscriptionRequest(event: { from: string; to: string }): Promise<void>;
	onIncomingPresence(event: { from: string; to: string; availability: 'available' | 'unavailable'; show?: string }): Promise<void>;
};

/** Alice, a local user, shares an XMPP direct message with ana@prosody.test when `sharesDm` */
const setup = ({ sharesDm = true } = {}) => {
	const updateStatus = jest.fn();
	mockModel('Users', {
		findOneLocalByUsernameIgnoringCase: async (username: string) => (username === 'alice' ? alice : null),
		findOneByUsername: async (username: string) => (username === ana.username ? ana : null),
		findOneById: async (id: string) => (id === alice._id ? alice : null),
		updateStatusAndStatusDefaultById: updateStatus,
	});
	mockModel('Rooms', {
		findOneXMPPDirectMessageByUserIdAndRemoteJid: async () => (sharesDm ? { _id: 'dm' } : null),
	});
	const service = new XMPPServerService() as unknown as Internals;
	service.server = { domain: 'rc.test', sendPresence: jest.fn(async () => undefined), sendSubscription: jest.fn(async () => undefined) };
	service.presenceEnabled = true;
	return { service, updateStatus };
};

describe('XMPPServerService presence (fmn-spiral-6 presence)', () => {
	it('answers a DM partner’s probe with the local user’s current presence, and nobody else’s (R1)', async () => {
		const { service } = setup();
		await service.onPresenceProbe({ from: 'ana@prosody.test/gajim', to: 'alice@rc.test' });
		expect(service.server.sendPresence).toHaveBeenCalledWith({ from: 'alice@rc.test', to: 'ana@prosody.test', availability: 'available', show: 'dnd' });

		const stranger = setup({ sharesDm: false });
		await stranger.service.onPresenceProbe({ from: 'ana@prosody.test/gajim', to: 'alice@rc.test' });
		expect(stranger.service.server.sendPresence).not.toHaveBeenCalled();
	});

	it('sends the current presence as soon as it approves a subscription (R2)', async () => {
		const { service } = setup();
		await service.onSubscriptionRequest({ from: 'ana@prosody.test', to: 'alice@rc.test' });

		expect(service.server.sendSubscription.mock.calls.map(([params]) => params.type)).toEqual(['subscribed', 'subscribe']);
		expect(service.server.sendPresence).toHaveBeenCalledWith(expect.objectContaining({ to: 'ana@prosody.test', show: 'dnd' }));
	});

	it('keeps a remote user available while any of their resources is, and offline once none is (R3)', async () => {
		const { service, updateStatus } = setup();
		const presence = (from: string, availability: 'available' | 'unavailable', show?: string) =>
			service.onIncomingPresence({ from, to: 'alice@rc.test', availability, ...(show && { show }) });

		await presence('ana@prosody.test/gajim', 'available', 'away');
		await presence('ana@prosody.test/phone', 'available');
		await presence('ana@prosody.test/phone', 'unavailable');
		await presence('ana@prosody.test/gajim', 'unavailable');

		expect(updateStatus.mock.calls.map(([, status]) => status)).toEqual([
			UserStatus.AWAY,
			UserStatus.ONLINE,
			UserStatus.AWAY,
			UserStatus.OFFLINE,
		]);
	});
});
