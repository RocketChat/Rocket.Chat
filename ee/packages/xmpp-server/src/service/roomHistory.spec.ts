import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';
import { deriveInboundMessageId } from './helpers/messageId';

const settings = new Map<string, unknown>();
const getReaderAccess = jest.fn();

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent() {
			return undefined;
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async (key: string) => settings.get(key) },
	api: { broadcast: jest.fn() },
	Message: {},
	Room: {},
	Abac: {
		getReaderAccess: (...args: unknown[]) => getReaderAccess(...args),
		encodeXmppLabel: async () => "<securitylabel xmlns='urn:xmpp:sec-label:0'/>",
	},
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

jest.mock('./helpers/xmppUser', () => ({
	createOrUpdateXMPPUser: async ({ jid }: { jid: string }) => ({ _id: `u-${jid}`, username: jid }),
	createOrUpdateRoomOccupant: jest.fn(),
}));

const configuration = { domain: 'rc.tld', port: 5269, mucSubdomain: 'conference', tlsCert: '', tlsKey: '', domainAllowList: [] };

const delegatesOf = (service = new XMPPServerService()) =>
	service.toCoreConfig(configuration as unknown as XMPPServerConfiguration).delegates;

describe('XMPPServerService room history (fmn-spiral-6 history)', () => {
	const stored = [
		{ _id: 'm2', msg: 'second', ts: new Date('2026-12-04T11:02:00Z'), u: { _id: 'ub', username: 'bob', name: 'Bob' } },
		{ _id: 'm1', msg: 'first', ts: new Date('2026-12-04T11:01:00Z'), u: { _id: 'ua', username: 'alice@remote.tld', name: 'Ali' } },
	];

	beforeEach(() => {
		settings.clear();
		jest.clearAllMocks();
	});

	it("reads the latest messages as the joining remote user, under their server's clearance, oldest first (R2, R4)", async () => {
		settings.set('ABAC_Security_Labels_In_Use', true);
		const clearance = [{ policyId: '1.2.3', classifications: [1, 2], keys: [] }];
		getReaderAccess.mockResolvedValue(clearance);
		const findVisibleUserMessagesPage = jest.fn(() => ({ toArray: async () => stored }));
		mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1' }) });
		mockModel('Messages', { findVisibleUserMessagesPage });

		const history = await delegatesOf()?.roomHistory?.({ roomId: 'team', occupantJid: 'carol@other.tld/pc', limit: 20 });

		expect(getReaderAccess).toHaveBeenCalledWith('u-carol@other.tld');
		expect(findVisibleUserMessagesPage).toHaveBeenCalledWith(clearance, 'r1', { limit: 20, newestFirst: true }, expect.anything());
		// A remote author is named by the nick they last used, a local one by their username
		expect(history).toEqual([
			{ id: 'm1', nick: 'Ali', body: 'first', ts: stored[1].ts },
			{ id: 'm2', nick: 'bob', body: 'second', ts: stored[0].ts },
		]);
	});

	it('reads as an unrestricted reader while no message was ever labelled, and as one cleared for nothing when the clearance cannot be read (R4)', async () => {
		const findVisibleUserMessagesPage = jest.fn(() => ({ toArray: async () => [] }));
		mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1' }) });
		mockModel('Messages', { findVisibleUserMessagesPage });
		const delegates = delegatesOf();

		await delegates?.roomHistory?.({ roomId: 'team', occupantJid: 'carol@other.tld/pc', limit: 5 });
		settings.set('ABAC_Security_Labels_In_Use', true);
		getReaderAccess.mockRejectedValue(new Error('down'));
		await delegates?.roomHistory?.({ roomId: 'team', occupantJid: 'carol@other.tld/pc', limit: 5 });

		expect(findVisibleUserMessagesPage.mock.calls.map((call) => (call as unknown[])[0])).toEqual(['unrestricted', []]);
	});

	it('gives no history of a room it does not host (R2)', async () => {
		mockModel('Rooms', { findOneByXMPPMucJid: async () => null });

		await expect(delegatesOf()?.roomHistory?.({ roomId: 'gone', occupantJid: 'carol@other.tld/pc', limit: 5 })).resolves.toEqual([]);
	});

	it("names a remote occupant's message by the id it will be stored under, unless that id is taken or there is no sender id (R1)", async () => {
		const service = new XMPPServerService();
		(service as unknown as { messageIdSecret: string }).messageIdSecret = 'secret';
		const expected = deriveInboundMessageId('secret', { rid: 'r1', authorKey: 'alice@remote.tld', senderId: 'a-1' });
		mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1' }) });
		mockModel('Messages', { findOneById: async () => null });
		const delegates = delegatesOf(service);

		await expect(delegates?.archiveIdOf?.({ roomId: 'team', occupantJid: 'alice@remote.tld/pc', id: 'a-1' })).resolves.toBe(expected);
		await expect(delegates?.archiveIdOf?.({ roomId: 'team', occupantJid: 'alice@remote.tld/pc' })).resolves.toBeUndefined();

		mockModel('Messages', { findOneById: async () => ({ _id: expected }) });
		await expect(delegates?.archiveIdOf?.({ roomId: 'team', occupantJid: 'alice@remote.tld/pc', id: 'a-1' })).resolves.toBeUndefined();
	});
});
