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
			// The author's JID gives each message its occupant id (fmn-spiral-6 occupant-id R2); a local author has none while the server is off
			{ id: 'm1', nick: 'Ali', authorJid: 'alice@remote.tld', body: 'first', ts: stored[1].ts },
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
	describe('archive queries (R5, R7)', () => {
		const page = (count: number) =>
			Array.from({ length: count }, (_, i) => ({
				_id: `m${i + 1}`,
				msg: `m${i + 1}`,
				ts: new Date(Date.UTC(2026, 11, 4, 11, i)),
				u: { _id: 'ub', username: 'bob' },
			}));
		const setupArchive = (
			found: ReturnType<typeof page>,
			anchors: Record<string, { _id: string; ts: Date; rid: string } & Record<string, unknown>> = {},
		) => {
			const findVisibleUserMessagesPage = jest.fn(() => ({ toArray: async () => found }));
			mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1', t: 'c', name: 'team' }) });
			mockModel('Users', { findOneByUsername: async () => null });
			mockModel('Subscriptions', { findOneByRoomIdAndUserId: async () => null });
			mockModel('Messages', { findVisibleUserMessagesPage, findOneById: async (id: string) => anchors[id] ?? null });
			return findVisibleUserMessagesPage;
		};
		const query = { roomId: 'team', requesterJid: 'carol@other.tld/pc', fromEnd: false, max: 2 };

		it('pages forward from the oldest, telling whether the archive has more', async () => {
			const find = setupArchive(page(3));

			const result = await delegatesOf()?.queryRoomArchive?.(query);

			expect(find).toHaveBeenCalledWith('unrestricted', 'r1', { limit: 3, newestFirst: false }, expect.anything());
			expect(result).toMatchObject({ allowed: true, complete: false, messages: [{ id: 'm1' }, { id: 'm2' }] });
		});

		it('pages back from the end, or from a message already seen, and still gives the page oldest first', async () => {
			const anchor = { _id: 'm9', ts: new Date(Date.UTC(2026, 11, 4, 12)), rid: 'r1' };
			const find = setupArchive(page(2).reverse(), { m9: anchor });
			const delegates = delegatesOf();

			const fromEnd = await delegates?.queryRoomArchive?.({ ...query, fromEnd: true });
			const before = await delegates?.queryRoomArchive?.({ ...query, before: 'm9' });

			expect(find.mock.calls.map((call) => (call as unknown[])[2])).toEqual([
				{ limit: 3, newestFirst: true },
				{ before: { _id: 'm9', ts: anchor.ts }, limit: 3, newestFirst: true },
			]);
			expect(fromEnd).toMatchObject({ complete: true, messages: [{ id: 'm1' }, { id: 'm2' }] });
			expect(before).toMatchObject({ complete: true, messages: [{ id: 'm1' }, { id: 'm2' }] });
		});

		it('answers a paging id that names no message of the room with item-not-found', async () => {
			setupArchive([], { other: { _id: 'other', ts: new Date(), rid: 'r2' } });
			const delegates = delegatesOf();

			await expect(delegates?.queryRoomArchive?.({ ...query, after: 'nope' })).resolves.toEqual({
				allowed: false,
				condition: 'item-not-found',
			});
			await expect(delegates?.queryRoomArchive?.({ ...query, after: 'other' })).resolves.toEqual({
				allowed: false,
				condition: 'item-not-found',
			});
		});

		it('takes no paging id of a message the requester’s server may not read, so paging cannot reveal it (R7)', async () => {
			settings.set('ABAC_Security_Labels_In_Use', true);
			getReaderAccess.mockResolvedValue([{ policyId: '1.2.3', classifications: [1], keys: [] }]);
			const hidden = {
				_id: 'secret',
				ts: new Date(),
				rid: 'r1',
				securityLabel: { policyId: '1.2.3', classification: 4, categories: [] },
				securityAccess: { policyId: '1.2.3', classification: 4, required: [], anyOf: [] },
			};
			const find = setupArchive([], { secret: hidden });

			await expect(delegatesOf()?.queryRoomArchive?.({ ...query, after: 'secret' })).resolves.toEqual({
				allowed: false,
				condition: 'item-not-found',
			});
			expect(find).not.toHaveBeenCalled();
		});

		it('refuses a requester the room would not let in, without recording a refused join', async () => {
			setupArchive(page(1));
			const createAuditServerEvent = jest.fn();
			mockModel('ServerEvents', { createAuditServerEvent });
			mockModel('Rooms', { findOneByXMPPMucJid: async () => ({ _id: 'r1', t: 'p', name: 'team' }) });

			await expect(delegatesOf()?.queryRoomArchive?.(query)).resolves.toEqual({ allowed: false, condition: 'forbidden' });
			expect(createAuditServerEvent).not.toHaveBeenCalled();
		});
	});
});
