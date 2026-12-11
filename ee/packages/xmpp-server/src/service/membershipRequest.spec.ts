import { mockModel } from '@rocket.chat/models/testing';

import { XMPPServerService } from './XMPPServerService';
import type { XMPPServerConfiguration } from './configuration';
import { MEMBERSHIP_REQUEST_APP_ID } from './helpers/membershipRequest';
import type { MembershipRequestValue } from './helpers/membershipRequest';

const Room = { createDirectMessage: jest.fn(async ({ to }: { to: string }) => ({ rid: `dm-${to}` })) };
const Message = { sendMessageWithValidation: jest.fn(async () => ({})) };

jest.mock('@rocket.chat/core-services', () => ({
	ServiceClass: class {
		onEvent() {
			return undefined;
		}
	},
	License: { hasModule: async () => false },
	Settings: { get: async () => undefined },
	api: { broadcast: jest.fn() },
	// Read when called, since the mock is set up before this file's constants exist
	get Message() {
		return Message;
	},
	get Room() {
		return Room;
	},
	Abac: {},
	Authorization: {},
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

/** Frank, a remote user, asks room r1 for membership; alice and bob own it, bob from another server */
const setup = ({
	room = { _id: 'r1', t: 'p', name: 'team', fname: 'Team' } as Record<string, unknown> | null,
	subscription = null as Record<string, unknown> | null,
} = {}) => {
	const createAuditServerEvent = jest.fn(async () => undefined);
	mockModel('Rooms', {
		findOneByXMPPMucJid: async () => room,
		findOneById: async (rid: string) => ({ _id: rid, t: 'd' }),
	});
	mockModel('Users', {
		findOneByUsername: async (username: string) =>
			username === 'frank@else.tld' ? { _id: 'u-frank', xmppFederation: { version: 1 } } : null,
		findOneById: async (id: string) => (id === 'rocket.cat' ? { _id: 'rocket.cat', username: 'rocket.cat' } : null),
		findByIds: () => ({
			toArray: async () => [
				{ _id: 'u-alice', username: 'alice' },
				{ _id: 'u-bob', username: 'bob@remote.tld', xmppFederation: { version: 1 } },
			],
		}),
	});
	mockModel('Subscriptions', {
		findOneByRoomIdAndUserId: async () => subscription,
		findByRoomIdAndRoles: () => ({ toArray: async () => [{ u: { _id: 'u-alice' } }, { u: { _id: 'u-bob' } }] }),
	});
	mockModel('ServerEvents', { createAuditServerEvent });
	const service = new XMPPServerService();
	const { delegates } = service.toCoreConfig({ ...configuration, fmnProfile: true } as unknown as XMPPServerConfiguration);
	const ask = (registration?: { nick: string; firstName?: string }) =>
		delegates?.requestMembership?.({ roomId: 'team', requesterJid: 'frank@else.tld/pc', ...(registration && { registration }) });
	return { ask, createAuditServerEvent };
};

describe('XMPPServerService membership requests (fmn-spiral-6 managed-rooms R12)', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('asks each owner on this server, in a direct message from the system user, to approve or deny', async () => {
		const { ask, createAuditServerEvent } = setup();

		await expect(ask({ nick: 'frank', firstName: 'Frank' })).resolves.toEqual({ ok: true });

		expect(createOrUpdateXMPPUser).toHaveBeenCalledWith(expect.objectContaining({ jid: 'frank@else.tld', name: 'frank' }));
		expect(Room.createDirectMessage).toHaveBeenCalledTimes(1);
		expect(Room.createDirectMessage).toHaveBeenCalledWith({ to: 'u-alice', from: 'rocket.cat' });
		const [sender, message] = Message.sendMessageWithValidation.mock.calls[0] as unknown as [
			{ _id: string },
			{ _id: string; rid: string; msg: string; blocks: any[] },
		];
		expect(sender._id).toBe('rocket.cat');
		expect(message).toMatchObject({ rid: 'dm-u-alice', msg: 'frank@else.tld asks to become a member of Team.' });

		const [request, decision] = message.blocks;
		expect(request.fields.map((field: { text: string }) => field.text)).toEqual(['Nickname', 'frank', 'First name', 'Frank']);
		expect(decision.elements.map((button: { actionId: string; appId: string }) => [button.actionId, button.appId])).toEqual([
			['approve', MEMBERSHIP_REQUEST_APP_ID],
			['deny', MEMBERSHIP_REQUEST_APP_ID],
		]);
		const value: MembershipRequestValue = JSON.parse(decision.elements[0].value);
		expect(value).toEqual({ rid: 'r1', jid: 'frank@else.tld', nick: 'frank', messageIds: [message._id] });

		expect(createAuditServerEvent).toHaveBeenCalledWith(
			'xmpp.room.membership.requested',
			{ room: { _id: 'r1', name: 'team' }, requester: 'frank@else.tld', nick: 'frank' },
			{ type: 'system', reason: 'xmpp-federation' },
		);
	});

	it('lets a non-member ask for the form, and asks nobody until the form arrives', async () => {
		const { ask } = setup();

		await expect(ask()).resolves.toEqual({ ok: true });
		expect(Message.sendMessageWithValidation).not.toHaveBeenCalled();
	});

	it('refuses a member with conflict, a banned user with forbidden, and an open room with not-allowed', async () => {
		await expect(setup({ subscription: { _id: 's' } }).ask({ nick: 'frank' })).resolves.toEqual({ ok: false, condition: 'conflict' });
		await expect(setup({ subscription: { _id: 's', status: 'BANNED' } }).ask()).resolves.toEqual({ ok: false, condition: 'forbidden' });
		await expect(setup({ room: { _id: 'r1', t: 'c', name: 'team' } }).ask()).resolves.toEqual({ ok: false, condition: 'not-allowed' });
		await expect(setup({ room: null }).ask()).resolves.toEqual({ ok: false, condition: 'item-not-found' });
		expect(Message.sendMessageWithValidation).not.toHaveBeenCalled();
	});
});
