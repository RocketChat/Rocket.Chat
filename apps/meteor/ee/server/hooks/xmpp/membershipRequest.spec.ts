import type { UiKitCoreAppBlockActionPayload } from '@rocket.chat/core-services';

import { XmppMembershipRequestModule } from './membershipRequest';

const addUsersToRoomMethod = jest.fn();
const notifyOnMessageChange = jest.fn();
const models = {
	Messages: { findOneById: jest.fn(), setBlocksById: jest.fn() },
	Rooms: { findOneById: jest.fn() },
	ServerEvents: { createAuditServerEvent: jest.fn() },
	Subscriptions: { findOneByRoomIdAndUserId: jest.fn() },
	Users: { findOneByUsername: jest.fn() },
};

jest.mock('@rocket.chat/core-services', () => ({
	ClientSafeError: class extends Error {
		constructor(public error: string) {
			super(error);
		}
	},
}));
// Read when used, since the mock is set up before this file's constants exist
jest.mock('@rocket.chat/models', () => ({
	get Messages() {
		return models.Messages;
	},
	get Rooms() {
		return models.Rooms;
	},
	get ServerEvents() {
		return models.ServerEvents;
	},
	get Subscriptions() {
		return models.Subscriptions;
	},
	get Users() {
		return models.Users;
	},
}));
jest.mock('../../../../server/lib/notifyListener', () => ({
	notifyOnMessageChange: (...args: unknown[]) => notifyOnMessageChange(...args),
}));
jest.mock('../../../../server/meteor-methods/rooms/addUsersToRoom', () => ({
	addUsersToRoomMethod: (...args: unknown[]) => addUsersToRoomMethod(...args),
}));

const request = { rid: 'r1', jid: 'frank@else.tld', nick: 'frank', messageIds: ['m-alice', 'm-carol'] };
const alice = { _id: 'u-alice', username: 'alice' };
const pending = (rid: string) => ({
	rid,
	u: { _id: 'rocket.cat' },
	blocks: [
		{ type: 'section', blockId: 'xmpp-membership-request' },
		{ type: 'actions', blockId: 'xmpp-membership-decision', elements: [] },
	],
});

const click = (actionId: string, value: unknown = request, message = 'm-alice') =>
	new XmppMembershipRequestModule().blockAction({
		appId: 'xmpp-membership-core',
		type: 'blockAction',
		actionId,
		triggerId: 't',
		container: { type: 'message', id: message },
		payload: { blockId: 'xmpp-membership-decision', value: JSON.stringify(value) },
		message,
		user: alice,
		visitor: undefined,
		room: 'dm-alice',
	} as unknown as UiKitCoreAppBlockActionPayload);

/** Alice owns r1 and reads her copy of the request in dm-alice; carol, another owner, has the other copy */
const setup = ({ owner = true, member = null as Record<string, unknown> | null } = {}) => {
	models.Messages.findOneById.mockImplementation(async (id: string) => pending(id === 'm-alice' ? 'dm-alice' : 'dm-carol'));
	models.Rooms.findOneById.mockResolvedValue({
		_id: 'r1',
		name: 'team',
		xmppFederation: { role: 'host-muc', muc: 'team@conference.rc.tld' },
	});
	models.Users.findOneByUsername.mockResolvedValue({ _id: 'u-frank' });
	models.Subscriptions.findOneByRoomIdAndUserId.mockImplementation(async (rid: string, uid: string) => {
		if (rid === 'dm-alice') {
			return { _id: 's-dm' };
		}
		if (uid === 'u-frank') {
			return member;
		}
		return owner ? { roles: ['owner'] } : { roles: [] };
	});
};

describe('XmppMembershipRequestModule (fmn-spiral-6 managed-rooms R12)', () => {
	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('makes the requester a member as the approving owner, audits it, and closes every owner’s copy', async () => {
		setup();

		await click('approve');

		expect(addUsersToRoomMethod).toHaveBeenCalledWith('u-alice', { rid: 'r1', users: ['frank@else.tld'] }, alice);
		expect(models.ServerEvents.createAuditServerEvent).toHaveBeenCalledWith(
			'xmpp.room.membership.approved',
			{ room: { _id: 'r1', name: 'team' }, requester: 'frank@else.tld', owner: 'alice' },
			{ type: 'system', reason: 'xmpp-federation' },
		);
		expect(models.Messages.setBlocksById).toHaveBeenCalledTimes(2);
		const [, blocks] = models.Messages.setBlocksById.mock.calls[1];
		expect(blocks[1]).toMatchObject({
			type: 'context',
			elements: [{ text: 'Approved by alice', i18n: { key: 'XMPP_Membership_Request_Approved', args: { username: 'alice' } } }],
		});
		expect(notifyOnMessageChange).toHaveBeenCalledWith({ id: 'm-carol' });
	});

	it('records a denial without touching the room', async () => {
		setup();

		await click('deny');

		expect(addUsersToRoomMethod).not.toHaveBeenCalled();
		expect(models.ServerEvents.createAuditServerEvent).toHaveBeenCalledWith(
			'xmpp.room.membership.denied',
			{ room: { _id: 'r1', name: 'team' }, requester: 'frank@else.tld', owner: 'alice' },
			{ type: 'system', reason: 'xmpp-federation' },
		);
		expect(models.Messages.setBlocksById.mock.calls[0][1][1].elements[0].text).toBe('Denied by alice');
	});

	it('does nothing twice: a request already decided keeps its outcome', async () => {
		setup();
		models.Messages.findOneById.mockResolvedValue({
			...pending('dm-alice'),
			blocks: [{ type: 'context', blockId: 'xmpp-membership-decision' }],
		});

		await click('approve');

		expect(addUsersToRoomMethod).not.toHaveBeenCalled();
		expect(models.ServerEvents.createAuditServerEvent).not.toHaveBeenCalled();
	});

	it('refuses anyone who does not own the room, and a value that does not name the message clicked', async () => {
		setup({ owner: false });
		await expect(click('approve')).rejects.toThrow('error-not-allowed');

		setup();
		await expect(click('approve', { ...request, messageIds: ['m-other'] })).rejects.toThrow('error-not-allowed');
		await expect(click('approve', 'not json')).rejects.toThrow('error-not-allowed');

		expect(addUsersToRoomMethod).not.toHaveBeenCalled();
		expect(models.Messages.setBlocksById).not.toHaveBeenCalled();
	});

	it('leaves a requester who already is a member where they are', async () => {
		setup({ member: { _id: 's-frank' } });

		await click('approve');

		expect(addUsersToRoomMethod).not.toHaveBeenCalled();
		expect(models.ServerEvents.createAuditServerEvent).toHaveBeenCalledWith(
			'xmpp.room.membership.approved',
			expect.anything(),
			expect.anything(),
		);
	});
});
