import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';
import { hostedRoomSettings, memberStanding, roomSettingsChange } from './helpers/roomStanding';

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

const HOSTED = { version: 1, role: 'host-muc', muc: 'team@conference.rc.tld', origin: 'rc.tld' } as const;

type Internals = {
	server: { domain: string; mucCreateRoom: jest.Mock; mucUpdateStanding: jest.Mock; mucDestroyRoom: jest.Mock };
	registerHostedRoom(room: unknown): Promise<void>;
	onRoomUpdated(room: unknown): Promise<void>;
	onSubscriptionChanged(subscription: unknown): Promise<void>;
	onRoomDeleted(rid: string): void;
};

const withServer = () => {
	const service = new XMPPServerService();
	const internals = service as unknown as Internals;
	internals.server = { domain: 'rc.tld', mucCreateRoom: jest.fn(), mucUpdateStanding: jest.fn(), mucDestroyRoom: jest.fn() };
	return { service, internals };
};

const authorizeJoin = (service: XMPPServerService, params: { occupantJid: string; password?: string }) =>
	service
		.toCoreConfig(configuration as unknown as XMPPServerConfiguration)
		.delegates?.authorizeMucJoin?.({ roomId: 'team', nick: 'alice', ...params });

describe('XMPPServerService managed rooms (fmn-spiral-6 managed-rooms)', () => {
	it("reads a member's affiliation from their room roles and their voice from the room's mutes (R5, R6)", () => {
		expect(memberStanding({}, 'alice', ['owner', 'moderator'])).toEqual({ affiliation: 'owner', voice: true });
		expect(memberStanding({}, 'alice', ['moderator'])).toEqual({ affiliation: 'admin', voice: true });
		expect(memberStanding({ muted: ['alice'] }, 'alice')).toEqual({ affiliation: 'member', voice: false });
		// In a read-only room only those given voice speak
		expect(memberStanding({ ro: true }, 'alice')).toEqual({ affiliation: 'member', voice: false });
		expect(memberStanding({ ro: true, unmuted: ['alice'] }, 'alice')).toEqual({ affiliation: 'member', voice: true });
	});

	it("describes a room's type from its join code, read-only flag and who sees real JIDs (R1, R4)", () => {
		expect(hostedRoomSettings({ xmppFederation: HOSTED })).toEqual({ passwordProtected: false, moderated: false, whois: 'anyone' });
		expect(hostedRoomSettings({ joinCodeRequired: true, ro: true, xmppFederation: { ...HOSTED, whois: 'moderators' } })).toEqual({
			passwordProtected: true,
			moderated: true,
			whois: 'moderators',
		});
	});

	it("gives the room's description with its type (fmn-spiral-6 server-info R1)", () => {
		expect(hostedRoomSettings({ description: 'Operations room', xmppFederation: HOSTED })).toMatchObject({
			description: 'Operations room',
		});
		expect(hostedRoomSettings({ description: '', xmppFederation: HOSTED })).not.toHaveProperty('description');
	});

	it('describes a room its owner made temporary (R15)', () => {
		expect(hostedRoomSettings({ xmppFederation: { ...HOSTED, temporary: true } })).toMatchObject({ temporary: true });
		expect(hostedRoomSettings({ xmppFederation: HOSTED })).not.toHaveProperty('temporary');
	});

	it('lets a members-only room take a password only under the FMN profile (R11, R14)', () => {
		const room = { t: 'p' as const, name: 'team', ro: false };
		expect(roomSettingsChange(room, { passwordProtected: true, password: 's3cret' })).toEqual({
			condition: 'not-acceptable',
			text: 'Only a public room takes a password',
		});
		expect(roomSettingsChange(room, { passwordProtected: true, password: 's3cret' }, true)).toEqual({ joinCode: 's3cret' });
		expect(roomSettingsChange(room, { passwordProtected: true }, true)).toMatchObject({ condition: 'not-acceptable' });
	});

	describe('joining a room with a join code (R2)', () => {
		const createAuditServerEvent = jest.fn();
		const setupRoom = (subscription: { status?: string; roles?: string[] } | null, t = 'c') => {
			createAuditServerEvent.mockClear();
			mockModel('Rooms', {
				findOneByXMPPMucJid: async () => ({ _id: 'r1', t, name: 'team', joinCodeRequired: true, joinCode: 's3cret', muted: [] }),
			});
			mockModel('Users', { findOneByUsername: async () => ({ _id: 'u-alice', xmppFederation: { version: 1 } }) });
			mockModel('Subscriptions', { findOneByRoomIdAndUserId: async () => subscription });
			mockModel('ServerEvents', { createAuditServerEvent });
		};

		it('refuses a non-member without the code, or with a wrong one, and records the refusal', async () => {
			setupRoom(null);
			const { service } = withServer();

			await expect(authorizeJoin(service, { occupantJid: 'alice@remote.tld/pc' })).resolves.toEqual({
				allow: false,
				reason: 'not-authorized',
			});
			await expect(authorizeJoin(service, { occupantJid: 'alice@remote.tld/pc', password: 'guess' })).resolves.toEqual({
				allow: false,
				reason: 'not-authorized',
			});
			expect(createAuditServerEvent).toHaveBeenCalledWith(
				'xmpp.room.join.refused',
				expect.objectContaining({ refusal: 'wrong-password' }),
				expect.anything(),
			);
		});

		it('admits a non-member with the code, and a member without it, each with their standing', async () => {
			setupRoom(null);
			const { service } = withServer();
			await expect(authorizeJoin(service, { occupantJid: 'alice@remote.tld/pc', password: 's3cret' })).resolves.toEqual({
				allow: true,
				affiliation: 'member',
				voice: true,
			});

			setupRoom({ roles: ['moderator'] });
			await expect(authorizeJoin(service, { occupantJid: 'alice@remote.tld/pc' })).resolves.toEqual({
				allow: true,
				affiliation: 'admin',
				voice: true,
			});
		});

		it('asks a member of a password-protected members-only room for the code too (fmn-spiral-6 managed-rooms R14)', async () => {
			setupRoom({ roles: [] }, 'p');
			const { service } = withServer();
			await expect(authorizeJoin(service, { occupantJid: 'alice@remote.tld/pc' })).resolves.toEqual({
				allow: false,
				reason: 'not-authorized',
			});
			await expect(authorizeJoin(service, { occupantJid: 'alice@remote.tld/pc', password: 's3cret' })).resolves.toEqual({
				allow: true,
				affiliation: 'member',
				voice: true,
			});

			setupRoom(null, 'p');
			await expect(authorizeJoin(service, { occupantJid: 'alice@remote.tld/pc', password: 's3cret' })).resolves.toEqual({
				allow: false,
				reason: 'members-only',
			});
		});
	});

	it('closes a hosted room in the core when Rocket.Chat deletes it, once, and ignores other rooms (R11)', async () => {
		const { internals } = withServer();
		await internals.registerHostedRoom({ _id: 'r1', t: 'c', u: { _id: 'owner' }, xmppFederation: HOSTED, muted: [] });

		internals.onRoomDeleted('elsewhere');
		internals.onRoomDeleted('r1');
		internals.onRoomDeleted('r1');

		expect(internals.server.mucDestroyRoom.mock.calls).toEqual([['team']]);
	});

	describe('keeping standings current (R7)', () => {
		const room = { _id: 'r1', t: 'c', u: { _id: 'owner' }, xmppFederation: HOSTED, muted: [] as string[] };

		it("gives the core a member's standing when their roles in a hosted room change, and ignores other rooms", async () => {
			mockModel('Users', { findOneById: async () => ({ _id: 'u-alice', username: 'alice@remote.tld', xmppFederation: { version: 1 } }) });
			const { internals } = withServer();
			await internals.registerHostedRoom(room);

			await internals.onSubscriptionChanged({ rid: 'r1', u: { _id: 'u-alice' }, roles: ['owner'] });
			await internals.onSubscriptionChanged({ rid: 'elsewhere', u: { _id: 'u-alice' }, roles: ['owner'] });

			expect(internals.server.mucUpdateStanding).toHaveBeenCalledTimes(1);
			expect(internals.server.mucUpdateStanding).toHaveBeenCalledWith({
				roomId: 'team',
				bareJid: 'alice@remote.tld',
				affiliation: 'owner',
				voice: true,
			});
		});

		it('gives the core every member’s standing when who may speak changes, and nothing for any other room update', async () => {
			const stored: typeof room & { topic?: string } = { ...room };
			mockModel('Rooms', { findOneById: async () => stored });
			mockModel('Subscriptions', {
				findByRoomId: () => ({ toArray: async () => [{ u: { _id: 'u-alice' } }, { u: { _id: 'u-diego' }, roles: ['owner'] }] }),
			});
			mockModel('Users', {
				findByIds: () => ({
					toArray: async () => [
						{ _id: 'u-alice', username: 'alice@remote.tld', xmppFederation: { version: 1 } },
						{ _id: 'u-diego', username: 'diego' },
					],
				}),
			});
			const { internals } = withServer();
			await internals.registerHostedRoom(room);

			stored.topic = 'new topic';
			await internals.onRoomUpdated({ _id: 'r1', xmppFederation: HOSTED });
			expect(internals.server.mucUpdateStanding).not.toHaveBeenCalled();

			stored.muted = ['alice@remote.tld'];
			await internals.onRoomUpdated({ _id: 'r1', xmppFederation: HOSTED });
			expect(internals.server.mucUpdateStanding.mock.calls.map(([call]) => call)).toEqual([
				{ roomId: 'team', bareJid: 'alice@remote.tld', affiliation: 'member', voice: false },
				{ roomId: 'team', bareJid: 'diego@rc.tld', affiliation: 'owner', voice: true },
			]);
		});
	});
});
