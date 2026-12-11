import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';

const createUserSubscription = jest.fn();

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
	Room: { createUserSubscription: (...args: unknown[]) => createUserSubscription(...args) },
}));

jest.mock('@rocket.chat/logger', () => ({
	Logger: class {
		debug = jest.fn();

		info = jest.fn();

		warn = jest.fn();

		error = jest.fn();
	},
}));

const createOrUpdateXMPPUser = jest.fn(async ({ jid }: { jid: string }) => ({ _id: `u-${jid}`, username: jid }));
const createOrUpdateRoomOccupant = jest.fn(async (nick: string, roomJid: string) => ({
	_id: `u-${nick}#${roomJid}`,
	username: `${nick}#${roomJid}`,
}));
jest.mock('./helpers/xmppUser', () => ({
	createOrUpdateXMPPUser: (options: { jid: string }) => createOrUpdateXMPPUser(options),
	createOrUpdateRoomOccupant: (nick: string, roomJid: string) => createOrUpdateRoomOccupant(nick, roomJid),
}));

const ROOM_JID = 'ops-logistics@conference.prosody.test';
const MIRROR = { _id: 'r1', t: 'p', xmppFederation: { version: 1, role: 'remote-muc', muc: ROOM_JID, origin: 'conference.prosody.test' } };

/** bruno is our user in the room; ana's real JID was disclosed; "guest" is a nick the room hides */
const setup = ({ members = [] as string[] } = {}) => {
	mockModel('Rooms', { findOneByXMPPMucJid: async () => MIRROR });
	mockModel('Subscriptions', {
		findOneByRoomIdAndUserId: async (_rid: string, uid: string) => (members.includes(uid) ? { _id: `s-${uid}` } : null),
	});
	const service = new XMPPServerService();
	const internals = service as unknown as {
		server: { remoteOccupantOf: (roomJid: string, nick: string) => { ours: boolean; jid?: string } };
		addRemoteOccupants(roomJid: string, nicks: string[]): Promise<void>;
	};
	internals.server = {
		remoteOccupantOf: (_roomJid, nick) => {
			if (nick === 'bruno') {
				return { ours: true };
			}
			return { ours: false, ...(nick === 'ana' && { jid: 'ana@prosody.test' }) };
		},
	};
	return (nicks: string[]) => internals.addRemoteOccupants(ROOM_JID, nicks);
};

describe('XMPPServerService occupants of remote rooms (fmn-spiral-6 remote-rooms R9)', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('makes each person the room shows a member of its mirror, by real JID when the room discloses it', async () => {
		await setup()(['ana', 'guest']);

		expect(createOrUpdateXMPPUser).toHaveBeenCalledWith(expect.objectContaining({ jid: 'ana@prosody.test', name: 'ana' }));
		expect(createOrUpdateRoomOccupant).toHaveBeenCalledWith('guest', ROOM_JID);
		expect(createUserSubscription.mock.calls.map(([options]) => (options as { userToBeAdded: { _id: string } }).userToBeAdded._id)).toEqual(
			['u-ana@prosody.test', `u-guest#${ROOM_JID}`],
		);
		expect(createUserSubscription).toHaveBeenCalledWith(expect.objectContaining({ room: MIRROR, skipSystemMessage: true }));
	});

	it('leaves out this server’s own users and anyone already a member', async () => {
		await setup({ members: ['u-ana@prosody.test'] })(['bruno', 'ana']);

		expect(createUserSubscription).not.toHaveBeenCalled();
		expect(createOrUpdateRoomOccupant).not.toHaveBeenCalledWith('bruno', ROOM_JID);
	});
});
