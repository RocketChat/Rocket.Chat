import { EventEmitter } from 'node:events';

import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';

const Room = {
	saveRoomSettingsAs: jest.fn(),
	eraseRoomAs: jest.fn(),
	performUserRemoval: jest.fn(),
	deleteEmptyRoom: jest.fn(async () => true),
};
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
const setup = (roles: string[] | null, room: Record<string, unknown> = ROOM, { fmnProfile = false, owners = 1, banned = false } = {}) => {
	const setXMPPFederationById = jest.fn();
	const createAuditServerEvent = jest.fn();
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
		findOneByRoomIdAndUserId: async () => (roles ? { roles, ...(banned && { status: 'BANNED' }) } : null),
		findByRoomIdAndRoles: () => ({ toArray: async () => Array.from({ length: owners }, (_, i) => ({ _id: `s${i}` })) }),
	});
	mockModel('ServerEvents', { createAuditServerEvent });
	const service = new XMPPServerService();
	const server = {
		domain: 'rc.tld',
		mucCreateRoom: jest.fn(),
		mucDestroyRoom: jest.fn(),
		mucUpdateStanding: jest.fn(),
		mucRemoveLocalOccupant: jest.fn(),
		mucKickOccupantByJid: jest.fn(),
	};
	(service as unknown as { server: typeof server }).server = server;
	const { delegates } = service.toCoreConfig({ ...configuration, fmnProfile } as unknown as XMPPServerConfiguration);
	(service as unknown as { configuration: unknown }).configuration = { ...configuration, fmnProfile };
	const requester = { roomId: 'team', requesterJid: 'bob@remote.tld/pc' };
	return {
		server,
		setXMPPFederationById,
		createAuditServerEvent,
		memberLeft: (userId: string) => service.removeHostedRoomMember('r1', userId),
		occupantLeft: async () => {
			const events = new EventEmitter();
			(service as unknown as { attachHandlers(server: unknown, config: unknown): void }).attachHandlers(
				Object.assign(events, { mucDomain: 'conference.rc.tld' }),
				configuration,
			);
			events.emit('muc.occupantLeft', { roomId: 'team', nick: 'bob', jid: 'bob@remote.tld/pc', reason: 'left' });
			await new Promise((resolve) => setImmediate(resolve));
		},
		registerHostedRoom: (hosted: unknown) =>
			(service as unknown as { registerHostedRoom(room: unknown): Promise<void> }).registerHostedRoom(hosted),
		form: () => delegates?.roomConfiguration?.(requester),
		configure: (change: Record<string, unknown>) => delegates?.configureRoom?.({ ...requester, change }),
		destroy: (reason?: string) => delegates?.destroyRoom?.({ ...requester, ...(reason && { reason }) }),
		cancelMembership: () => delegates?.cancelMembership?.(requester),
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
			config: {
				name: 'Team',
				description: 'Planning',
				public: true,
				passwordProtected: false,
				moderated: false,
				whois: 'anyone',
				persistent: true,
			},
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

	it('answers a refusal that crossed the service broker not-allowed, with Rocket.Chat’s reason (R11)', async () => {
		const reason = "Editing an ABAC managed room's description is not allowed";
		Room.saveRoomSettingsAs.mockRejectedValueOnce(
			Object.assign(new Error(`${reason} [error-action-not-allowed]`), {
				type: 'ClientSafeError',
				error: `${reason} [error-action-not-allowed]`,
				reason,
				isClientSafe: true,
				errorType: 'Meteor.Error',
			}),
		);

		await expect(setup(['owner']).configure({ description: 'Ops' })).resolves.toEqual({
			ok: false,
			condition: 'not-allowed',
			text: reason,
		});
	});

	it('answers a failure internal-server-error', async () => {
		Room.saveRoomSettingsAs.mockRejectedValueOnce(new Error('connection lost'));

		await expect(setup(['owner']).configure({ description: 'Ops' })).resolves.toEqual({ ok: false, condition: 'internal-server-error' });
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

describe('XMPPServerService password-protected members-only and temporary rooms (fmn-spiral-6 managed-rooms R14, R15)', () => {
	const PRIVATE = { ...ROOM, t: 'p' };

	beforeEach(() => {
		jest.clearAllMocks();
		hasPermission.mockResolvedValue(true);
	});

	it('sets a password on a members-only room under the FMN profile only (R14)', async () => {
		await expect(
			setup(['owner'], PRIVATE, { fmnProfile: true }).configure({ passwordProtected: true, password: 's3cret' }),
		).resolves.toEqual({
			ok: true,
		});
		expect(Room.saveRoomSettingsAs).toHaveBeenCalledWith('u-bob', 'r1', { joinCode: 's3cret' });

		Room.saveRoomSettingsAs.mockClear();
		await expect(setup(['owner'], PRIVATE).configure({ password: 's3cret' })).resolves.toMatchObject({
			ok: false,
			condition: 'not-acceptable',
		});
		expect(Room.saveRoomSettingsAs).not.toHaveBeenCalled();
	});

	it('makes a room temporary or persistent again under the FMN profile, and shows it in the form (R15)', async () => {
		const temporary = setup(['owner'], ROOM, { fmnProfile: true });
		await expect(temporary.configure({ persistent: false })).resolves.toEqual({ ok: true });
		expect(temporary.setXMPPFederationById).toHaveBeenCalledWith('r1', { ...HOSTED, temporary: true });

		const madeTemporary = { ...ROOM, xmppFederation: { ...HOSTED, temporary: true } };
		await expect(setup(['owner'], madeTemporary, { fmnProfile: true }).form()).resolves.toMatchObject({ config: { persistent: false } });

		const persistent = setup(['owner'], madeTemporary, { fmnProfile: true });
		await persistent.configure({ persistent: true });
		expect(persistent.setXMPPFederationById).toHaveBeenCalledWith('r1', HOSTED);
	});

	it('keeps every room persistent off the FMN profile (R11, R15)', async () => {
		const { configure, setXMPPFederationById } = setup(['owner']);
		await expect(configure({ persistent: false })).resolves.toEqual({
			ok: false,
			condition: 'not-acceptable',
			text: 'Every room here is persistent',
		});
		expect(setXMPPFederationById).not.toHaveBeenCalled();
	});

	it('deletes a temporary room as the system once its last member gave up their membership, and audits it (R15, R16)', async () => {
		const madeTemporary = { ...ROOM, xmppFederation: { ...HOSTED, temporary: true } };
		const { cancelMembership, createAuditServerEvent } = setup(['member'], madeTemporary, { fmnProfile: true });

		await cancelMembership();

		expect(Room.deleteEmptyRoom).toHaveBeenCalledWith('r1');
		expect(createAuditServerEvent).toHaveBeenCalledWith(
			'xmpp.room.temporary.deleted',
			{ room: { _id: 'r1', name: 'team' } },
			{ type: 'system', reason: 'xmpp-federation' },
		);
	});

	it('deletes a temporary room when its last member on this server leaves it in Rocket.Chat (R15)', async () => {
		const madeTemporary = { ...ROOM, xmppFederation: { ...HOSTED, temporary: true } };
		const { memberLeft, server } = setup(['owner'], madeTemporary, { fmnProfile: true });
		mockModel('Users', { findOneById: async () => ({ _id: 'u-alice', username: 'alice' }) });

		await memberLeft('u-alice');

		expect(server.mucRemoveLocalOccupant).toHaveBeenCalledWith({ roomId: 'team', nick: 'alice' });
		expect(Room.deleteEmptyRoom).toHaveBeenCalledWith('r1');
	});

	it('leaves a persistent room, a room with members left, and any room off the FMN profile (R15)', async () => {
		await setup(['member'], ROOM, { fmnProfile: true }).occupantLeft();
		expect(Room.deleteEmptyRoom).not.toHaveBeenCalled();

		const madeTemporary = { ...ROOM, xmppFederation: { ...HOSTED, temporary: true } };
		await setup(['member'], madeTemporary).occupantLeft();
		expect(Room.deleteEmptyRoom).not.toHaveBeenCalled();

		Room.deleteEmptyRoom.mockResolvedValueOnce(false);
		const { occupantLeft, createAuditServerEvent } = setup(['member'], madeTemporary, { fmnProfile: true });
		await occupantLeft();
		expect(createAuditServerEvent).not.toHaveBeenCalled();
	});
});

describe('XMPPServerService remote members of hosted rooms (fmn-spiral-6 managed-rooms R16)', () => {
	const MEMBERS_ONLY = { ...ROOM, t: 'p' };

	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('keeps a remote member of a members-only or an open room when their presence ends (R16)', async () => {
		await setup(['member'], MEMBERS_ONLY).occupantLeft();
		await setup(['member'], ROOM).occupantLeft();

		expect(Room.performUserRemoval).not.toHaveBeenCalled();
		expect(Room.deleteEmptyRoom).not.toHaveBeenCalled();
	});

	it('ends a remote member’s membership of an open room when they give it up (R16)', async () => {
		const { cancelMembership, server } = setup(['member'], ROOM);

		await expect(cancelMembership()).resolves.toEqual({ ok: true });

		expect(Room.performUserRemoval).toHaveBeenCalledWith(ROOM, expect.objectContaining({ _id: 'u-bob' }));
		expect(server.mucKickOccupantByJid).toHaveBeenCalledWith({ roomId: 'team', bareJid: 'bob@remote.tld' });
	});

	it('ends a remote member’s membership when they give it up, and takes them out of the live room', async () => {
		const { cancelMembership, server } = setup(['member'], MEMBERS_ONLY);

		await expect(cancelMembership()).resolves.toEqual({ ok: true });

		expect(Room.performUserRemoval).toHaveBeenCalledWith(MEMBERS_ONLY, expect.objectContaining({ _id: 'u-bob' }));
		expect(server.mucKickOccupantByJid).toHaveBeenCalledWith({ roomId: 'team', bareJid: 'bob@remote.tld' });
	});

	it('refuses to end the membership of a non-member, a banned user, or the room’s last owner', async () => {
		await expect(setup(null, MEMBERS_ONLY).cancelMembership()).resolves.toEqual({ ok: false, condition: 'item-not-found' });
		await expect(setup(['owner'], MEMBERS_ONLY).cancelMembership()).resolves.toEqual({ ok: false, condition: 'not-allowed' });
		await expect(setup(['member'], MEMBERS_ONLY, { banned: true }).cancelMembership()).resolves.toEqual({
			ok: false,
			condition: 'forbidden',
		});
		expect(Room.performUserRemoval).not.toHaveBeenCalled();

		await expect(setup(['owner'], MEMBERS_ONLY, { owners: 2 }).cancelMembership()).resolves.toEqual({ ok: true });
	});
});
