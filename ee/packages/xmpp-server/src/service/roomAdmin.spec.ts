import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';

const Room = {
	removeUserFromRoomAs: jest.fn(),
	setMemberVoice: jest.fn(),
	setUserBanned: jest.fn(),
	addUsersToRoomAs: jest.fn(),
	addUserRoleRoomScoped: jest.fn(),
	removeUserRoleRoomScoped: jest.fn(),
	addModeratorForRoomModerator: jest.fn(),
	saveRoomTopic: jest.fn(),
};
const hasPermission = jest.fn();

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
	Authorization: { hasPermission: (...args: unknown[]) => hasPermission(...args) },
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
jest.mock('./helpers/xmppUser', () => ({
	createOrUpdateXMPPUser: (options: { jid: string }) => createOrUpdateXMPPUser(options),
	createOrUpdateRoomOccupant: jest.fn(),
}));

const configuration = { domain: 'rc.tld', port: 5269, mucSubdomain: 'conference', tlsCert: '', tlsKey: '', domainAllowList: [] };

const remote = (jid: string) => ({ _id: `u-${jid}`, username: jid, xmppFederation: { version: 1 } });

/** Bob, a remote user, asks about room r1; each user's subscription to it is `subscriptions[username]` */
const setup = (
	subscriptions: Record<string, { roles?: string[]; status?: string } | null>,
	users: Record<string, unknown> = {},
	fmnProfile = false,
) => {
	mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1', t: 'p', name: 'team' }) });
	mockModel('Users', {
		findOneByUsername: async (username: string) =>
			users[username] ?? (username.includes('@') && username in subscriptions ? remote(username) : null),
		findOneLocalByUsernameIgnoringCase: async (username: string) => (username === 'diego' ? { _id: 'u-diego', username: 'diego' } : null),
		findByIds: (ids: string[]) => ({ toArray: async () => ids.map((id) => remote(id.replace(/^u-/, ''))) }),
	});
	mockModel('Subscriptions', {
		findOneByRoomIdAndUserId: async (_rid: string, uid: string) => subscriptions[uid.replace(/^u-/, '')] ?? null,
		findByRoomId: () => ({
			toArray: async () => Object.entries(subscriptions).map(([username, sub]) => ({ u: { _id: `u-${username}` }, ...sub })),
		}),
	});
	const service = new XMPPServerService();
	(service as unknown as { server: { domain: string } }).server = { domain: 'rc.tld' };
	const { delegates } = service.toCoreConfig({ ...configuration, fmnProfile } as unknown as XMPPServerConfiguration);
	const administer = (change: Record<string, unknown>) =>
		delegates?.administerRoom?.({ roomId: 'team', requesterJid: 'bob@remote.tld/pc', change: change as never });
	return { delegates, administer };
};

describe('XMPPServerService room administration (fmn-spiral-6 managed-rooms R9, R10)', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('kicks and silences as the requester, so Rocket.Chat’s permissions decide', async () => {
		const { administer } = setup({ 'bob@remote.tld': { roles: ['moderator'] }, 'carol@remote.tld': {} });

		await expect(administer({ targetJid: 'carol@remote.tld', kick: true })).resolves.toEqual({ ok: true });
		await expect(administer({ targetJid: 'carol@remote.tld', voice: false })).resolves.toEqual({ ok: true });
		await expect(administer({ targetJid: 'diego@rc.tld', voice: true })).resolves.toEqual({ ok: true });

		expect(Room.removeUserFromRoomAs).toHaveBeenCalledWith('u-bob@remote.tld', 'r1', 'carol@remote.tld');
		expect(Room.setMemberVoice).toHaveBeenCalledWith('u-bob@remote.tld', 'r1', 'carol@remote.tld', false);
		expect(Room.setMemberVoice).toHaveBeenCalledWith('u-bob@remote.tld', 'r1', 'diego', true);
	});

	it('answers a Rocket.Chat refusal with not-allowed, and the last owner’s removal with conflict', async () => {
		const { administer } = setup({ 'bob@remote.tld': { roles: ['owner'] }, 'carol@remote.tld': {} });

		Room.removeUserFromRoomAs.mockRejectedValueOnce(Object.assign(new Error('no'), { error: 'error-not-allowed' }));
		await expect(administer({ targetJid: 'carol@remote.tld', kick: true })).resolves.toEqual({ ok: false, condition: 'not-allowed' });

		Room.removeUserRoleRoomScoped.mockRejectedValueOnce(Object.assign(new Error('last'), { error: 'error-remove-last-owner' }));
		await expect(administer({ targetJid: 'bob@remote.tld', affiliation: 'member' })).resolves.toEqual({ ok: false, condition: 'conflict' });
	});

	it('bans, admits and promotes through the Rocket.Chat changes that stand for each affiliation (SREQ-141, 142, 144, 145)', async () => {
		const { administer } = setup({
			'bob@remote.tld': { roles: ['owner'] },
			'carol@remote.tld': {},
			'dave@remote.tld': { roles: ['moderator'] },
		});

		await administer({ targetJid: 'carol@remote.tld', affiliation: 'outcast' });
		expect(Room.setUserBanned).toHaveBeenCalledWith('u-bob@remote.tld', 'r1', 'carol@remote.tld', true);

		await administer({ targetJid: 'carol@remote.tld', affiliation: 'admin' });
		expect(Room.addUserRoleRoomScoped).toHaveBeenCalledWith('u-bob@remote.tld', 'u-carol@remote.tld', 'r1', 'moderator');

		await administer({ targetJid: 'dave@remote.tld', affiliation: 'owner' });
		expect(Room.removeUserRoleRoomScoped).toHaveBeenCalledWith('u-bob@remote.tld', 'u-dave@remote.tld', 'r1', 'moderator');
		expect(Room.addUserRoleRoomScoped).toHaveBeenCalledWith('u-bob@remote.tld', 'u-dave@remote.tld', 'r1', 'owner');

		// A JID Rocket.Chat has not seen becomes a user, then a member
		await administer({ targetJid: 'frank@else.tld', affiliation: 'member' });
		expect(createOrUpdateXMPPUser).toHaveBeenCalledWith(expect.objectContaining({ jid: 'frank@else.tld' }));
		expect(Room.addUsersToRoomAs).toHaveBeenCalledWith('u-bob@remote.tld', 'r1', ['frank@else.tld']);
	});

	it('lifts a ban before admitting the user again', async () => {
		const { administer } = setup({ 'bob@remote.tld': { roles: ['moderator'] }, 'carol@remote.tld': { status: 'BANNED' } });

		await administer({ targetJid: 'carol@remote.tld', affiliation: 'member' });

		expect(Room.setUserBanned).toHaveBeenCalledWith('u-bob@remote.tld', 'r1', 'carol@remote.tld', false);
		expect(Room.addUsersToRoomAs).toHaveBeenCalledWith('u-bob@remote.tld', 'r1', ['carol@remote.tld']);
	});

	it('keeps the XEP-0045 ranks: members change no affiliation, admins none at or above admin', async () => {
		const asMember = setup({ 'bob@remote.tld': {}, 'carol@remote.tld': {} });
		await expect(asMember.administer({ targetJid: 'carol@remote.tld', affiliation: 'outcast' })).resolves.toEqual({
			ok: false,
			condition: 'forbidden',
		});

		const asAdmin = setup({ 'bob@remote.tld': { roles: ['moderator'] }, 'alice@remote.tld': { roles: ['owner'] } });
		await expect(asAdmin.administer({ targetJid: 'alice@remote.tld', affiliation: 'outcast' })).resolves.toEqual({
			ok: false,
			condition: 'not-allowed',
		});
		await expect(asAdmin.administer({ targetJid: 'nobody@else.tld', voice: true })).resolves.toEqual({
			ok: false,
			condition: 'item-not-found',
		});
		expect(Room.setUserBanned).not.toHaveBeenCalled();
	});

	it('makes a moderator through the room moderator role, as the owner asking (R9, SREQ-140)', async () => {
		const { administer } = setup({
			'bob@remote.tld': { roles: ['owner'] },
			'carol@remote.tld': {},
			'dave@remote.tld': { roles: ['moderator'] },
		});

		await expect(administer({ targetJid: 'carol@remote.tld', moderator: true })).resolves.toEqual({ ok: true });
		await expect(administer({ targetJid: 'dave@remote.tld', moderator: true })).resolves.toEqual({ ok: true });

		expect(Room.addUserRoleRoomScoped).toHaveBeenCalledTimes(1);
		expect(Room.addUserRoleRoomScoped).toHaveBeenCalledWith('u-bob@remote.tld', 'u-carol@remote.tld', 'r1', 'moderator');
		expect(Room.addModeratorForRoomModerator).not.toHaveBeenCalled();
	});

	it('lets a room moderator make a moderator under the FMN profile, through the room, and audits who asked (R13)', async () => {
		const createAuditServerEvent = jest.fn(async () => undefined);
		const { administer } = setup({ 'bob@remote.tld': { roles: ['moderator'] }, 'carol@remote.tld': {} }, {}, true);
		mockModel('ServerEvents', { createAuditServerEvent });

		await expect(administer({ targetJid: 'carol@remote.tld', moderator: true })).resolves.toEqual({ ok: true });

		expect(Room.addModeratorForRoomModerator).toHaveBeenCalledWith('u-bob@remote.tld', 'r1', 'u-carol@remote.tld');
		expect(Room.addUserRoleRoomScoped).not.toHaveBeenCalled();
		expect(createAuditServerEvent).toHaveBeenCalledWith(
			'xmpp.room.moderator.granted',
			{ room: { _id: 'r1', name: 'team' }, requester: 'bob@remote.tld', member: 'carol@remote.tld' },
			{ type: 'system', reason: 'xmpp-federation' },
		);
	});

	it('refuses a room moderator’s grant off the FMN profile, and a member’s under it (R13)', async () => {
		const off = setup({ 'bob@remote.tld': { roles: ['moderator'] }, 'carol@remote.tld': {} });
		await expect(off.administer({ targetJid: 'carol@remote.tld', moderator: true })).resolves.toEqual({
			ok: false,
			condition: 'forbidden',
		});

		const member = setup({ 'bob@remote.tld': {}, 'carol@remote.tld': {} }, {}, true);
		await expect(member.administer({ targetJid: 'carol@remote.tld', moderator: true })).resolves.toEqual({
			ok: false,
			condition: 'forbidden',
		});
		expect(Room.addModeratorForRoomModerator).not.toHaveBeenCalled();
	});

	it('lists who holds an affiliation to those XEP-0045 lets read the list (§9.2, §10.5)', async () => {
		const { delegates } = setup({
			'bob@remote.tld': { roles: ['moderator'] },
			'carol@remote.tld': { status: 'BANNED' },
			'dave@remote.tld': {},
		});
		const list = (affiliation: 'outcast' | 'owner') =>
			delegates?.listRoomAffiliation?.({ roomId: 'team', requesterJid: 'bob@remote.tld/pc', affiliation });

		await expect(list('outcast')).resolves.toEqual({ allowed: true, items: [{ jid: 'carol@remote.tld', affiliation: 'outcast' }] });
		await expect(list('owner')).resolves.toEqual({ allowed: false, condition: 'forbidden' });
	});

	it('makes a new subject the topic when Rocket.Chat lets the requester edit the room (R10)', async () => {
		const { delegates } = setup({ 'bob@remote.tld': { roles: ['moderator'] } });
		const change = () => delegates?.changeRoomSubject?.({ roomId: 'team', requesterJid: 'bob@remote.tld/pc', subject: 'New plan' });

		hasPermission.mockResolvedValueOnce(true);
		await expect(change()).resolves.toBe(true);
		expect(hasPermission).toHaveBeenCalledWith('u-bob@remote.tld', 'edit-room', 'r1');
		expect(Room.saveRoomTopic).toHaveBeenCalledWith('r1', 'New plan', expect.objectContaining({ _id: 'u-bob@remote.tld' }));

		hasPermission.mockResolvedValueOnce(false);
		await expect(change()).resolves.toBe(false);
		expect(Room.saveRoomTopic).toHaveBeenCalledTimes(1);
	});

	it('keeps the topic of an ABAC-managed room, as Rocket.Chat’s edit panel does (R10)', async () => {
		const { delegates } = setup({ 'bob@remote.tld': { roles: ['moderator'] } });
		mockModel('Rooms', {
			findOneByXMPPMucJid: async () => ({
				_id: 'r1',
				t: 'p',
				name: 'team',
				topic: 'Plan',
				abacAttributes: [{ key: 'level', values: ['secret'] }],
			}),
		});
		const change = (subject: string) => delegates?.changeRoomSubject?.({ roomId: 'team', requesterJid: 'bob@remote.tld/pc', subject });

		hasPermission.mockResolvedValueOnce(true);
		await expect(change('New plan')).resolves.toBe(false);
		expect(Room.saveRoomTopic).not.toHaveBeenCalled();

		hasPermission.mockResolvedValueOnce(true);
		await expect(change('Plan')).resolves.toBe(true);
	});
});
