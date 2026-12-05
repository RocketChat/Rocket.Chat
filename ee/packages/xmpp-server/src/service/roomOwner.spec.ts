import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';

const Room = { saveRoomSettingsAs: jest.fn(), eraseRoomAs: jest.fn() };
const hasPermission = jest.fn(async () => true);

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
	// Read when called, since the mock is set up before this file's constants exist
	get Room() {
		return Room;
	},
	Abac: {},
	Authorization: { hasPermission: (...args: unknown[]) => hasPermission(...(args as [])) },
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

const HOSTED = { version: 1, role: 'host-muc', muc: 'team@conference.rc.tld', origin: 'rc.tld' } as const;

const ROOM = { _id: 'r1', t: 'c', name: 'team', fname: 'Team', description: 'Planning', ro: false, xmppFederation: HOSTED };

/** Bob, a remote user, asks about room r1, holding the room roles given; the room is `room` */
const setup = (roles: string[] | null, room: Record<string, unknown> = ROOM) => {
	const setXMPPFederationById = jest.fn();
	mockModel('Rooms', {
		findOneByXMPPMucJid: async () => room,
		findOneById: async () => room,
		setXMPPFederationById,
	});
	mockModel('Users', {
		findOneByUsername: async (username: string) =>
			username === 'bob@remote.tld' ? { _id: 'u-bob', username, xmppFederation: { version: 1 } } : null,
	});
	mockModel('Subscriptions', {
		findOneByRoomIdAndUserId: async () => (roles ? { roles } : null),
	});
	const service = new XMPPServerService();
	const server = { domain: 'rc.tld', mucCreateRoom: jest.fn(), mucDestroyRoom: jest.fn(), mucUpdateStanding: jest.fn() };
	(service as unknown as { server: typeof server }).server = server;
	const { delegates } = service.toCoreConfig(configuration as unknown as XMPPServerConfiguration);
	const requester = { roomId: 'team', requesterJid: 'bob@remote.tld/pc' };
	return {
		server,
		setXMPPFederationById,
		registerHostedRoom: (hosted: unknown) =>
			(service as unknown as { registerHostedRoom(room: unknown): Promise<void> }).registerHostedRoom(hosted),
		form: () => delegates?.roomConfiguration?.(requester),
		configure: (change: Record<string, unknown>) => delegates?.configureRoom?.({ ...requester, change }),
		destroy: (reason?: string) => delegates?.destroyRoom?.({ ...requester, ...(reason && { reason }) }),
	};
};

describe('XMPPServerService room configuration (fmn-spiral-6 managed-rooms R11)', () => {
	beforeEach(() => {
		jest.clearAllMocks();
		hasPermission.mockResolvedValue(true);
	});

	it('shows the room’s settings to its owner only (XEP-0045 §10.2)', async () => {
		await expect(setup(['owner']).form()).resolves.toEqual({
			allowed: true,
			config: { name: 'Team', description: 'Planning', public: true, passwordProtected: false, moderated: false, whois: 'anyone' },
		});
		await expect(setup(['moderator']).form()).resolves.toEqual({ allowed: false, condition: 'forbidden' });
		await expect(setup(null).form()).resolves.toEqual({ allowed: false, condition: 'forbidden' });
	});

	it('saves what the form changed as the owner, so Rocket.Chat’s permissions decide', async () => {
		const { configure } = setup(['owner']);

		await expect(configure({ name: 'Team', description: 'Ops', public: false, moderated: true })).resolves.toEqual({ ok: true });

		expect(Room.saveRoomSettingsAs).toHaveBeenCalledWith('u-bob', 'r1', { roomDescription: 'Ops', roomType: 'p', readOnly: true });
		expect(hasPermission).toHaveBeenCalledWith('u-bob', 'edit-room', 'r1');
	});

	it('sets a password on a public room, keeps the current one when none is given, and clears it when protection is off (R2)', async () => {
		await setup(['owner']).configure({ passwordProtected: true, password: 's3cret' });
		expect(Room.saveRoomSettingsAs).toHaveBeenLastCalledWith('u-bob', 'r1', { joinCode: 's3cret' });

		const protectedRoom = { ...ROOM, joinCodeRequired: true };
		Room.saveRoomSettingsAs.mockClear();
		await expect(setup(['owner'], protectedRoom).configure({ passwordProtected: true })).resolves.toEqual({ ok: true });
		expect(Room.saveRoomSettingsAs).not.toHaveBeenCalled();

		await setup(['owner'], protectedRoom).configure({ passwordProtected: false });
		expect(Room.saveRoomSettingsAs).toHaveBeenLastCalledWith('u-bob', 'r1', { joinCode: '' });
	});

	it('refuses with not-acceptable a password on a members-only room, or protection without a password', async () => {
		await expect(setup(['owner']).configure({ public: false, password: 's3cret' })).resolves.toMatchObject({
			ok: false,
			condition: 'not-acceptable',
		});
		await expect(setup(['owner']).configure({ passwordProtected: true })).resolves.toMatchObject({
			ok: false,
			condition: 'not-acceptable',
		});
		expect(Room.saveRoomSettingsAs).not.toHaveBeenCalled();
	});

	it('keeps who sees real JIDs on the room and gives the core the new setting at once (R4)', async () => {
		const { configure, setXMPPFederationById, server, registerHostedRoom } = setup(['owner']);
		await registerHostedRoom(ROOM);
		server.mucCreateRoom.mockClear();

		await configure({ whois: 'moderators' });

		expect(setXMPPFederationById).toHaveBeenCalledWith('r1', { ...HOSTED, whois: 'moderators' });
		expect(server.mucCreateRoom).toHaveBeenCalled();
	});

	it('refuses a configuration to anyone but an owner, and to an owner Rocket.Chat does not let edit the room', async () => {
		await expect(setup(['moderator']).configure({ moderated: true })).resolves.toEqual({ ok: false, condition: 'forbidden' });

		hasPermission.mockResolvedValueOnce(false);
		await expect(setup(['owner']).configure({ moderated: true })).resolves.toEqual({ ok: false, condition: 'not-allowed' });

		Room.saveRoomSettingsAs.mockRejectedValueOnce(Object.assign(new Error('no'), { error: 'error-action-not-allowed' }));
		await expect(setup(['owner']).configure({ public: false })).resolves.toEqual({ ok: false, condition: 'not-allowed' });
	});

	it('deletes the room as its owner, then closes it for its occupants with the owner’s reason (§10.9)', async () => {
		const { destroy, server, registerHostedRoom } = setup(['owner']);
		await registerHostedRoom(ROOM);

		await expect(destroy('Moving on')).resolves.toEqual({ ok: true });

		expect(Room.eraseRoomAs).toHaveBeenCalledWith('u-bob', 'r1');
		expect(server.mucDestroyRoom).toHaveBeenCalledWith('team', 'Moving on');
	});

	it('destroys nothing for anyone but an owner, or when Rocket.Chat refuses the deletion', async () => {
		const asModerator = setup(['moderator']);
		await expect(asModerator.destroy()).resolves.toEqual({ ok: false, condition: 'forbidden' });

		const asOwner = setup(['owner']);
		await asOwner.registerHostedRoom(ROOM);
		Room.eraseRoomAs.mockRejectedValueOnce(Object.assign(new Error('no'), { error: 'error-not-allowed' }));
		await expect(asOwner.destroy()).resolves.toEqual({ ok: false, condition: 'not-allowed' });
		expect(asOwner.server.mucDestroyRoom).not.toHaveBeenCalled();
	});
});
