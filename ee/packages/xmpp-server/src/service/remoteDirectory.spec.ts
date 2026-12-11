import { Emitter } from '@rocket.chat/emitter';
import { mockModel } from '@rocket.chat/models/testing';
import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import type { XMPPServer } from '../XMPPServer';
import type { XMPPServerEventMap } from '../events';
import { RemoteDirectory } from './remoteDirectory';
import type { RemoteDirectoryDeps } from './remoteDirectory';
import { IqErrorResponse, IqTimeoutError } from '../iq/IqTracker';
import { NS_DISCO_INFO, NS_SEARCH } from '../xml/namespaces';

const permittedXmppPeers = jest.fn();

jest.mock('@rocket.chat/core-services', () => ({
	Abac: { permittedXmppPeers: (...args: unknown[]) => permittedXmppPeers(...args) },
}));

const stanza = (text: string): Element => parse(text) as unknown as Element;

const ROOM = 'ops@conference.remote.tld';
const ROOM_INFO = `<identity category='conference' type='text' name='Operations'/><feature var='http://jabber.org/protocol/muc'/>`;

const cursor = <T>(items: T[]) => ({ toArray: async () => items });

/** A running server whose peers answer disco#info with `info(to)` and anything else with `other(iq)` */
const fakeServer = ({
	info = () => ROOM_INFO,
	other,
}: {
	info?: (to: string) => string | Error;
	other?: (iq: Element) => Element;
} = {}) => {
	const emitter = new Emitter<XMPPServerEventMap>();
	const requestIq = jest.fn(async (iq: Element) => {
		if (iq.getChild('query', NS_DISCO_INFO)) {
			const body = info(iq.attrs.to);
			if (body instanceof Error) {
				throw body;
			}
			return stanza(`<iq type='result' id='x'><query xmlns='${NS_DISCO_INFO}'>${body}</query></iq>`);
		}
		if (!other) {
			throw new IqErrorResponse('feature-not-implemented', iq);
		}
		return other(iq);
	});
	const server = {
		isRunning: true,
		domain: 'rc.tld',
		mucDomain: 'conference.rc.tld',
		requestIq,
		hasRemoteMucSession: () => false,
		on: (type: keyof XMPPServerEventMap, handler: never) => emitter.on(type, handler),
	} as unknown as XMPPServer;
	return { server, emitter, requestIq };
};

const setup = (server: XMPPServer, overrides: Partial<RemoteDirectoryDeps> = {}) => {
	const deps = {
		server: () => server,
		allowList: () => [],
		securityLabelsOn: () => false,
		clearanceOf: jest.fn(async () => undefined),
		addressOf: (user: { username?: string }) => (user.username ? `${user.username}@rc.tld` : undefined),
		mirrorRemoteRoom: jest.fn(async () => ({ rid: 'mirror', name: 'ops-remote', created: true })),
		undoMirror: jest.fn(async () => undefined),
		announceJoin: jest.fn(async () => undefined),
		joinRemoteMUC: jest.fn(async (_userId: string, _rid: string, _password?: string) => undefined),
		keepRoomPassword: jest.fn(async () => undefined),
		leaveRemoteMUC: jest.fn(async () => undefined),
		logger: { warn: jest.fn(), error: jest.fn() },
		joinTimeoutMs: 1_000,
		...overrides,
	} satisfies RemoteDirectoryDeps;
	return { directory: new RemoteDirectory(deps), deps };
};

const mockLocalUser = (user: Record<string, unknown> | null = { _id: 'u1', username: 'alice' }) =>
	mockModel('Users', { findOneById: jest.fn().mockResolvedValue(user) });

const mockNoMirror = () => {
	mockModel('Rooms', { findOneByXMPPMucJid: jest.fn().mockResolvedValue(null) });
	mockModel('Subscriptions', { findOneByRoomIdAndUserId: jest.fn().mockResolvedValue(null) });
};

describe('RemoteDirectory.joinRoom (fmn-spiral-6 remote-rooms)', () => {
	beforeEach(() => {
		permittedXmppPeers.mockReset();
		mockLocalUser();
		mockNoMirror();
	});

	it.each([
		['not.a room@', 'invalid-address'],
		['ops@conference.remote.tld/nick', 'invalid-address'],
		['team@conference.rc.tld', 'own-domain'],
		['ops@conference.other.tld', 'domain-not-allowed'],
	])('R1: refuses %s before asking anything (%s)', async (address, reason) => {
		const { server, requestIq } = fakeServer();
		const { directory } = setup(server, { allowList: () => ['conference.remote.tld'] });

		await expect(directory.joinRoom('u1', address)).resolves.toMatchObject({ ok: false, reason });
		expect(requestIq).not.toHaveBeenCalled();
	});

	it('R1: joins a room that states no label while labels are on, whatever clearance its domain holds', async () => {
		const { server, emitter } = fakeServer();
		const { directory } = setup(server, {
			securityLabelsOn: () => true,
			joinRemoteMUC: jest.fn(async () => {
				emitter.emit('muc.remoteJoined', { roomJid: ROOM, localJid: 'alice@rc.tld', nick: 'alice', occupants: [] });
			}),
		});

		await expect(directory.joinRoom('u1', ROOM)).resolves.toMatchObject({ ok: true, rid: 'mirror' });
		expect(permittedXmppPeers).not.toHaveBeenCalled();
	});

	it('R1, R10: refuses an address that is not a room, and a password-protected room joined without its password, without mirroring', async () => {
		const notRoom = setup(fakeServer({ info: () => `<identity category='client' type='pc'/>` }).server);
		await expect(notRoom.directory.joinRoom('u1', ROOM)).resolves.toMatchObject({ reason: 'not-found' });

		const locked = setup(fakeServer({ info: () => `${ROOM_INFO}<feature var='muc_passwordprotected'/>` }).server);
		await expect(locked.directory.joinRoom('u1', ROOM)).resolves.toMatchObject({ reason: 'password-required' });

		const missing = setup(fakeServer({ info: (to) => new IqErrorResponse('item-not-found', stanza(`<iq to='${to}'/>`)) }).server);
		await expect(missing.directory.joinRoom('u1', ROOM)).resolves.toMatchObject({ reason: 'not-found', condition: 'item-not-found' });

		for (const { deps } of [notRoom, locked, missing]) {
			expect(deps.mirrorRemoteRoom).not.toHaveBeenCalled();
		}
	});

	describe('password-protected rooms', () => {
		const LOCKED_INFO = `${ROOM_INFO}<feature var='muc_passwordprotected'/>`;
		const answering = (emitter: Emitter<XMPPServerEventMap>, condition?: string) =>
			jest.fn(async (_userId: string, _rid: string, _password?: string) => {
				if (condition) {
					emitter.emit('muc.remoteJoinFailed', { roomJid: ROOM, localJid: 'alice@rc.tld', condition });
				} else {
					emitter.emit('muc.remoteJoined', { roomJid: ROOM, localJid: 'alice@rc.tld', nick: 'alice', occupants: [] });
				}
			});

		it('R10, R11: joins with the password given and keeps it once the room accepts', async () => {
			const { server, emitter } = fakeServer({ info: () => LOCKED_INFO });
			const { directory, deps } = setup(server, { joinRemoteMUC: answering(emitter) });

			await expect(directory.joinRoom('u1', ROOM, '1234')).resolves.toMatchObject({ ok: true, rid: 'mirror', alreadyMember: false });
			expect(deps.joinRemoteMUC).toHaveBeenCalledWith('u1', 'mirror', '1234');
			expect(deps.keepRoomPassword).toHaveBeenCalledWith('mirror', '1234');
			expect(deps.announceJoin).toHaveBeenCalledWith(
				{ rid: 'mirror', name: 'ops-remote', created: true },
				{ _id: 'u1', username: 'alice' },
			);
		});

		it('R10: answers wrong-password and leaves nothing behind when the room refuses the password', async () => {
			const { server, emitter } = fakeServer({ info: () => LOCKED_INFO });
			const { directory, deps } = setup(server, { joinRemoteMUC: answering(emitter, 'not-authorized') });

			await expect(directory.joinRoom('u1', ROOM, 'nope')).resolves.toEqual({
				ok: false,
				reason: 'wrong-password',
				condition: 'not-authorized',
			});
			expect(deps.undoMirror).toHaveBeenCalled();
			expect(deps.keepRoomPassword).not.toHaveBeenCalled();
		});

		it('D36: tells the room a member joined only once the remote room accepts them', async () => {
			const { server, emitter } = fakeServer({ info: () => LOCKED_INFO });
			const existing = { rid: 'mirror', name: 'ops-remote', created: false };
			const refused = setup(server, {
				mirrorRemoteRoom: jest.fn(async () => existing),
				joinRemoteMUC: answering(emitter, 'not-authorized'),
			});

			await refused.directory.joinRoom('u1', ROOM, 'nope');
			expect(refused.deps.announceJoin).not.toHaveBeenCalled();

			const accepted = setup(server, { mirrorRemoteRoom: jest.fn(async () => existing), joinRemoteMUC: answering(emitter) });
			await accepted.directory.joinRoom('u1', ROOM, '1234');
			expect(accepted.deps.announceJoin).toHaveBeenCalledWith(existing, { _id: 'u1', username: 'alice' });
		});

		it('R10: asks for a password when a room that advertised none refuses the join as not authorized', async () => {
			const { server, emitter } = fakeServer();
			const { directory, deps } = setup(server, { joinRemoteMUC: answering(emitter, 'not-authorized') });

			await expect(directory.joinRoom('u1', ROOM)).resolves.toMatchObject({ ok: false, reason: 'password-required' });
			expect(deps.undoMirror).toHaveBeenCalled();
		});

		it('R11, R13: a member giving a password rejoins with it, keeps it, and stays a member when it is refused', async () => {
			mockModel('Rooms', {
				findOneByXMPPMucJid: jest
					.fn()
					.mockResolvedValue({ _id: 'mirror', name: 'ops-remote', xmppFederation: { version: 1, role: 'remote-muc', muc: ROOM } }),
			});
			mockModel('Subscriptions', { findOneByRoomIdAndUserId: jest.fn().mockResolvedValue({ _id: 's1' }) });

			const accepted = fakeServer({ info: () => LOCKED_INFO });
			const member = setup(accepted.server, { joinRemoteMUC: answering(accepted.emitter) });
			await expect(member.directory.joinRoom('u1', ROOM, 'new')).resolves.toEqual({
				ok: true,
				rid: 'mirror',
				name: 'ops-remote',
				alreadyMember: true,
			});
			expect(member.deps.keepRoomPassword).toHaveBeenCalledWith('mirror', 'new');

			const refused = fakeServer({ info: () => LOCKED_INFO });
			const stale = setup(refused.server, { joinRemoteMUC: answering(refused.emitter, 'not-authorized') });
			await expect(stale.directory.joinRoom('u1', ROOM, 'old')).resolves.toMatchObject({ reason: 'wrong-password' });
			expect(stale.deps.undoMirror).not.toHaveBeenCalled();
			expect(stale.deps.mirrorRemoteRoom).not.toHaveBeenCalled();
		});
	});

	it('R1: refuses a room whose label the domain is not cleared for while labels are on', async () => {
		permittedXmppPeers.mockResolvedValue([]);
		const label = `<securitylabel xmlns='urn:xmpp:sec-label:0'><displaymarking>SECRET</displaymarking><label/></securitylabel>`;
		const { directory, deps } = setup(fakeServer({ info: () => `${ROOM_INFO}${label}` }).server, { securityLabelsOn: () => true });

		await expect(directory.joinRoom('u1', ROOM)).resolves.toMatchObject({ reason: 'not-cleared' });
		expect(permittedXmppPeers).toHaveBeenCalledWith(
			expect.objectContaining({ peers: [{ domain: 'conference.remote.tld', abacAttributes: undefined }] }),
		);
		expect(deps.mirrorRemoteRoom).not.toHaveBeenCalled();
	});

	it('R2: mirrors the room, joins it and answers once the room sends self-presence', async () => {
		const { server, emitter } = fakeServer();
		const { directory, deps } = setup(server, {
			joinRemoteMUC: jest.fn(async () => {
				emitter.emit('muc.remoteJoined', { roomJid: ROOM, localJid: 'alice@rc.tld', nick: 'alice', occupants: [] });
			}),
		});

		await expect(directory.joinRoom('u1', ' Ops@Conference.Remote.tld ')).resolves.toEqual({
			ok: true,
			rid: 'mirror',
			name: 'ops-remote',
			alreadyMember: false,
		});
		expect(deps.mirrorRemoteRoom).toHaveBeenCalledWith(ROOM, expect.objectContaining({ _id: 'u1' }));
		expect(deps.joinRemoteMUC).toHaveBeenCalledWith('u1', 'mirror', undefined);
		expect(deps.undoMirror).not.toHaveBeenCalled();
	});

	it('R2: rejoins a room the user is already a member of, without a second mirror', async () => {
		mockModel('Rooms', {
			findOneByXMPPMucJid: jest
				.fn()
				.mockResolvedValue({ _id: 'mirror', name: 'ops-remote', xmppFederation: { version: 1, role: 'remote-muc', muc: ROOM } }),
		});
		mockModel('Subscriptions', { findOneByRoomIdAndUserId: jest.fn().mockResolvedValue({ _id: 's1' }) });
		const { directory, deps } = setup(fakeServer().server);

		await expect(directory.joinRoom('u1', ROOM)).resolves.toEqual({ ok: true, rid: 'mirror', name: 'ops-remote', alreadyMember: true });
		expect(deps.joinRemoteMUC).toHaveBeenCalledWith('u1', 'mirror');
		expect(deps.mirrorRemoteRoom).not.toHaveBeenCalled();
	});

	it('R2: refuses an address whose mirror is not a remote room', async () => {
		mockModel('Rooms', {
			findOneByXMPPMucJid: jest.fn().mockResolvedValue({ _id: 'hosted', xmppFederation: { version: 1, role: 'hosted' } }),
		});
		const { directory } = setup(fakeServer().server);

		await expect(directory.joinRoom('u1', ROOM)).resolves.toMatchObject({ reason: 'not-found' });
	});

	it('R3: undoes the mirror and answers with the reason when the room refuses the join', async () => {
		const { server, emitter } = fakeServer();
		const { directory, deps } = setup(server, {
			joinRemoteMUC: jest.fn(async () => {
				emitter.emit('muc.remoteJoinFailed', { roomJid: ROOM, localJid: 'alice@rc.tld', condition: 'registration-required' });
			}),
		});

		await expect(directory.joinRoom('u1', ROOM)).resolves.toEqual({ ok: false, reason: 'refused', condition: 'registration-required' });
		expect(deps.undoMirror).toHaveBeenCalledWith(
			{ rid: 'mirror', name: 'ops-remote', created: true },
			expect.objectContaining({ _id: 'u1' }),
		);
		expect(deps.leaveRemoteMUC).not.toHaveBeenCalled();
	});

	it('R3: leaves the room and undoes the mirror when it answers nothing in time', async () => {
		const { directory, deps } = setup(fakeServer().server, { joinTimeoutMs: 10 });

		await expect(directory.joinRoom('u1', ROOM)).resolves.toEqual({ ok: false, reason: 'timeout' });
		expect(deps.leaveRemoteMUC).toHaveBeenCalledWith('u1', 'mirror');
		expect(deps.undoMirror).toHaveBeenCalled();
	});

	it('R3: undoes the mirror when the join cannot be sent', async () => {
		const { directory, deps } = setup(fakeServer().server, {
			joinRemoteMUC: jest.fn(async () => {
				throw new IqTimeoutError('remote.tld');
			}),
		});

		await expect(directory.joinRoom('u1', ROOM)).resolves.toEqual({ ok: false, reason: 'timeout' });
		expect(deps.undoMirror).toHaveBeenCalled();
	});

	it('R1: refuses while federation is not running', async () => {
		const { server } = fakeServer();
		const { directory } = setup({ ...server, isRunning: false } as XMPPServer);

		await expect(directory.joinRoom('u1', ROOM)).resolves.toEqual({ ok: false, reason: 'federation-off' });
	});
});

describe('RemoteDirectory.browseRooms (fmn-spiral-6 remote-rooms)', () => {
	const items = (iq: Element) =>
		stanza(
			iq.attrs.to === 'remote.tld'
				? `<iq type='result' id='x'><query xmlns='http://jabber.org/protocol/disco#items'><item jid='conference.remote.tld'/></query></iq>`
				: `<iq type='result' id='x'><query xmlns='http://jabber.org/protocol/disco#items'><item jid='${ROOM}' name='Ops'/><item jid='chat@conference.remote.tld'/></query></iq>`,
		);
	const info = (to: string) =>
		to === 'remote.tld' ? `<identity category='server' type='im'/>` : `${ROOM_INFO}<feature var='muc_membersonly'/>`;

	it('R4: lists the rooms of the conference service a server address leads to, with what each says of itself', async () => {
		mockModel('Rooms', { findByXMPPMucJids: jest.fn(() => cursor([])) });
		mockModel('Subscriptions', { findByUserIdAndRoomIds: jest.fn(() => cursor([])) });
		const { directory } = setup(fakeServer({ info, other: items }).server);

		const list = await directory.browseRooms('u1', 'remote.tld');

		expect(list).toMatchObject({ ok: true, service: 'conference.remote.tld', truncated: false });
		expect(list.ok && list.rooms[0]).toEqual({
			jid: ROOM,
			name: 'Operations',
			membersOnly: true,
			passwordProtected: false,
			moderated: false,
		});
	});

	it('R4: lists the rooms of a server with no recorded clearance while labels are on', async () => {
		mockModel('Rooms', { findByXMPPMucJids: jest.fn(() => cursor([])) });
		mockModel('Subscriptions', { findByUserIdAndRoomIds: jest.fn(() => cursor([])) });
		const { directory } = setup(fakeServer({ info, other: items }).server, { securityLabelsOn: () => true });

		await expect(directory.browseRooms('u1', 'remote.tld')).resolves.toMatchObject({ ok: true, service: 'conference.remote.tld' });
	});

	it('R5: marks the rooms the user is already in with their local room', async () => {
		mockModel('Rooms', {
			findByXMPPMucJids: jest.fn(() =>
				cursor([
					{ _id: 'mirror', name: 'ops-remote', xmppFederation: { version: 1, role: 'remote-muc', muc: ROOM } },
					{ _id: 'other', name: 'chat-remote', xmppFederation: { version: 1, role: 'remote-muc', muc: 'chat@conference.remote.tld' } },
				]),
			),
		});
		const findByUserIdAndRoomIds = jest.fn(() => cursor([{ rid: 'mirror' }]));
		mockModel('Subscriptions', { findByUserIdAndRoomIds });
		const { directory } = setup(fakeServer({ info, other: items }).server);

		const list = await directory.browseRooms('u1', 'remote.tld');

		expect(list.ok && list.rooms.map((room) => room.joined)).toEqual([{ rid: 'mirror', name: 'ops-remote' }, undefined]);
		expect(findByUserIdAndRoomIds).toHaveBeenCalledWith('u1', ['mirror', 'other'], expect.anything());
	});

	it('R4: refuses a JID instead of a server address, and a server without a conference service', async () => {
		const { directory } = setup(
			fakeServer({
				info: () => `<identity category='server' type='im'/>`,
				other: () => stanza(`<iq type='result'><query xmlns='http://jabber.org/protocol/disco#items'/></iq>`),
			}).server,
		);

		await expect(directory.browseRooms('u1', 'alice@remote.tld')).resolves.toMatchObject({ reason: 'invalid-address' });
		await expect(directory.browseRooms('u1', 'remote.tld')).resolves.toMatchObject({ reason: 'not-found' });
	});
});

describe('RemoteDirectory user search (fmn-spiral-6 remote-rooms)', () => {
	const searchServer = () =>
		fakeServer({
			info: () => `<identity category='directory' type='user'/><feature var='${NS_SEARCH}'/>`,
			other: (iq) =>
				iq.attrs.type === 'get'
					? stanza(`<iq type='result' id='x'><query xmlns='${NS_SEARCH}'><instructions>Find</instructions><nick/></query></iq>`)
					: stanza(`<iq type='result' id='x'><query xmlns='${NS_SEARCH}'><item jid='ada@remote.tld'><nick>ada</nick></item></query></iq>`),
		});

	it('R6: gives the fields of the search form of a server', async () => {
		const { directory } = setup(searchServer().server);

		await expect(directory.userSearchForm('remote.tld')).resolves.toEqual({
			ok: true,
			service: 'remote.tld',
			instructions: 'Find',
			fields: [{ var: 'nick', type: 'text-single', required: false }],
		});
	});

	it('R6: asks a server with no recorded clearance for its search form while labels are on', async () => {
		const { directory } = setup(searchServer().server, { securityLabelsOn: () => true });

		await expect(directory.userSearchForm('remote.tld')).resolves.toMatchObject({ ok: true, service: 'remote.tld' });
	});

	it('R6: searches the server with the fields given and gives the users it finds', async () => {
		const { server, requestIq } = searchServer();
		const { directory } = setup(server);

		await expect(directory.searchUsers('remote.tld', { nick: 'ada' })).resolves.toEqual({
			ok: true,
			service: 'remote.tld',
			columns: [{ var: 'nick' }],
			users: [{ jid: 'ada@remote.tld', fields: { nick: 'ada' } }],
		});
		const submitted = requestIq.mock.calls.map(([iq]) => iq).find((iq) => iq.attrs.type === 'set');
		expect(submitted?.getChild('query', NS_SEARCH)?.getChildText('nick')).toBe('ada');
	});

	it('R6: answers no-search for a server that offers no user search', async () => {
		const { directory } = setup(
			fakeServer({
				info: () => `<identity category='server' type='im'/>`,
				other: () => stanza(`<iq type='result'><query xmlns='http://jabber.org/protocol/disco#items'/></iq>`),
			}).server,
		);

		await expect(directory.userSearchForm('remote.tld')).resolves.toEqual({ ok: false, reason: 'no-search' });
	});

	it('R7: finds active local users by username and name, with their JID and split name', async () => {
		const findActiveLocalHumansByUsernameAndName = jest.fn(() =>
			cursor([
				{ _id: 'u1', username: 'ada', name: 'Ada King Lovelace' },
				{ _id: 'u2', username: 'mono', name: 'Mono' },
			]),
		);
		mockModel('Users', { findActiveLocalHumansByUsernameAndName });
		const { directory } = setup(fakeServer().server);

		await expect(directory.searchLocalUsers({ query: { nick: 'a', last: 'Lovelace' }, limit: 50 })).resolves.toEqual([
			{ jid: 'ada@rc.tld', nick: 'ada', first: 'Ada', last: 'King Lovelace' },
			{ jid: 'mono@rc.tld', nick: 'mono', first: 'Mono' },
		]);
		expect(findActiveLocalHumansByUsernameAndName).toHaveBeenCalledWith(
			{ username: 'a', nameParts: ['Lovelace'] },
			expect.objectContaining({ limit: 50, projection: { _id: 1, username: 1, name: 1 } }),
		);
	});
});
