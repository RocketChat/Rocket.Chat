import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { MucRoom } from './MucRoom';
import type { MucRoomDeps } from './MucRoom';
import { MucService } from './MucService';
import { roleOf } from './standing';
import { resolveConfig } from '../config';
import { buildDiscoReply } from '../iq/disco';
import type { Logger } from '../logger';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const ROOM = 'team@conference.rc.tld';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const join = (jid: string, nick: string, extra = '') =>
	p(`<presence from='${jid}' to='${ROOM}/${nick}'><x xmlns='http://jabber.org/protocol/muc'>${extra}</x></presence>`);

const setup = (deps: Partial<MucRoomDeps> = {}) => {
	const sent: Element[] = [];
	const events: string[] = [];
	const room = new MucRoom({ roomJid: ROOM, send: (stanza) => sent.push(stanza), emit: (event) => events.push(event), ...deps });
	return { room, sent, events };
};

/** The `<item/>` of the presence `nick` was last shown with, as `to` received it */
const itemSeenBy = (sent: Element[], to: string, nick: string) =>
	sent
		.filter((stanza) => stanza.name === 'presence' && stanza.attrs.to === to && stanza.attrs.from === `${ROOM}/${nick}`)
		.pop()
		?.getChild('x', 'http://jabber.org/protocol/muc#user')
		?.getChild('item')?.attrs;

const statusCodes = (stanza: Element | undefined) =>
	stanza
		?.getChild('x', 'http://jabber.org/protocol/muc#user')
		?.getChildren('status')
		.map((status) => status.attrs.code);

/** Admits each joiner with the standing `standings` gives their bare JID */
const authorizeAs =
	(
		standings: Record<string, Partial<{ affiliation: 'owner' | 'admin' | 'member' | 'none'; voice: boolean }>>,
	): MucRoomDeps['authorizeJoin'] =>
	async ({ occupantJid }) => ({ allow: true, ...standings[occupantJid.split('/')[0]] });

describe('managed rooms (fmn-spiral-6 managed-rooms)', () => {
	it('gives owners and admins the moderator role, and takes the voice of anyone else who has none (R6)', () => {
		expect(roleOf({ affiliation: 'owner', voice: false })).toBe('moderator');
		expect(roleOf({ affiliation: 'admin' })).toBe('moderator');
		expect(roleOf({ affiliation: 'member' })).toBe('participant');
		expect(roleOf({ affiliation: 'member', voice: false })).toBe('visitor');
		expect(roleOf({ affiliation: 'none', voice: false })).toBe('visitor');
	});

	it('describes its type from the settings it was registered with (R1)', () => {
		const config = resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger });
		const service = new MucService({ config, events: { emit: () => undefined } as never, logger: silentLogger, send: () => undefined });
		const featuresOf = (roomId: string) =>
			buildDiscoReply(
				p(
					`<iq type='get' id='d' from='a@b/c' to='${roomId}@conference.rc.tld'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>`,
				),
				config,
				() => [],
				(id) => service.describeRoom(id),
			)
				?.getChild('query')
				?.getChildren('feature')
				.map((feature) => feature.attrs.var);

		service.createRoom({ roomId: 'open', public: true });
		service.createRoom({ roomId: 'guarded', public: false, settings: { passwordProtected: true, moderated: true, whois: 'moderators' } });

		expect(featuresOf('open')).toEqual(
			expect.arrayContaining(['muc_persistent', 'muc_public', 'muc_open', 'muc_unsecured', 'muc_unmoderated', 'muc_nonanonymous']),
		);
		expect(featuresOf('guarded')).toEqual(
			expect.arrayContaining([
				'muc_persistent',
				'muc_hidden',
				'muc_membersonly',
				'muc_passwordprotected',
				'muc_moderated',
				'muc_semianonymous',
			]),
		);

		service.createRoom({ roomId: 'guarded', settings: { moderated: false } });
		expect(featuresOf('guarded')).toEqual(expect.arrayContaining(['muc_unmoderated', 'muc_unsecured', 'muc_nonanonymous']));
	});

	it('describes a password-protected members-only room, and a temporary one, under the FMN profile (R14, R15)', () => {
		const config = resolveConfig({ domain: 'rc.tld', requireTls: false, logger: silentLogger });
		const service = new MucService({ config, events: { emit: () => undefined } as never, logger: silentLogger, send: () => undefined });
		const featuresOf = (roomId: string) =>
			buildDiscoReply(
				p(
					`<iq type='get' id='d' from='a@b/c' to='${roomId}@conference.rc.tld'><query xmlns='http://jabber.org/protocol/disco#info'/></iq>`,
				),
				config,
				() => [],
				(id) => service.describeRoom(id),
			)
				?.getChild('query')
				?.getChildren('feature')
				.map((feature) => feature.attrs.var);

		service.createRoom({ roomId: 'ops', public: false, settings: { passwordProtected: true, temporary: true } });

		const features = featuresOf('ops');
		expect(features).toEqual(expect.arrayContaining(['muc_membersonly', 'muc_passwordprotected', 'muc_temporary']));
		expect(features).not.toContain('muc_persistent');
	});

	it('hands the password a join carries to the room, and answers a refused one with not-authorized (R2)', async () => {
		const authorizeJoin = jest.fn(async () => ({ allow: false as const, reason: 'not-authorized' as const }));
		const { room, sent } = setup({ authorizeJoin });

		await room.handleJoin(join('alice@remote.tld/pc', 'alice', '<password>s3cret</password>'));

		expect(authorizeJoin).toHaveBeenCalledWith(expect.objectContaining({ password: 's3cret' }));
		expect(sent[0].getChild('error')?.attrs.type).toBe('auth');
		expect(sent[0].getChild('error')?.getChild('not-authorized')).toBeDefined();
		expect(room.listOccupants()).toEqual([]);
	});

	it("shows each occupant's affiliation, role and real JID to everyone in a non-anonymous room, and says so on join (R4, R5)", async () => {
		const { room, sent } = setup({ authorizeJoin: authorizeAs({ 'alice@remote.tld': { affiliation: 'admin' } }) });
		room.addLocalOccupant({ nick: 'diego', realJid: 'diego@rc.tld/rocketchat', affiliation: 'owner' });

		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@other.tld/pc', 'bob'));

		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'diego')).toMatchObject({
			affiliation: 'owner',
			role: 'moderator',
			jid: 'diego@rc.tld/rocketchat',
		});
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'alice')).toMatchObject({
			affiliation: 'admin',
			role: 'moderator',
			jid: 'alice@remote.tld/pc',
		});
		expect(itemSeenBy(sent, 'alice@remote.tld/pc', 'bob')).toMatchObject({
			affiliation: 'none',
			role: 'participant',
			jid: 'bob@other.tld/pc',
		});
		const bobSelf = sent.find((stanza) => stanza.attrs.to === 'bob@other.tld/pc' && statusCodes(stanza)?.includes('110'));
		expect(statusCodes(bobSelf)).toContain('100');
	});

	it('shows real JIDs only to moderators in a semi-anonymous room (R4)', async () => {
		const { room, sent } = setup({
			settings: { whois: 'moderators' },
			authorizeJoin: authorizeAs({ 'alice@remote.tld': { affiliation: 'admin' }, 'bob@other.tld': { affiliation: 'member' } }),
		});

		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@other.tld/pc', 'bob'));

		expect(itemSeenBy(sent, 'alice@remote.tld/pc', 'bob')?.jid).toBe('bob@other.tld/pc');
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'alice')?.jid).toBeUndefined();
		// Each occupant still sees their own
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'bob')?.jid).toBe('bob@other.tld/pc');
		const bobSelf = sent.find((stanza) => stanza.attrs.to === 'bob@other.tld/pc' && statusCodes(stanza)?.includes('110'));
		expect(statusCodes(bobSelf)).not.toContain('100');
	});

	it('refuses a message from an occupant without voice, and neither reflects nor hands it on (R8)', async () => {
		const { room, sent, events } = setup({ authorizeJoin: authorizeAs({ 'alice@remote.tld': { voice: false } }) });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		sent.length = 0;

		await room.handleGroupchatMessage(
			p(`<message from='alice@remote.tld/pc' to='${ROOM}' type='groupchat' id='m1'><body>hi</body></message>`),
		);

		expect(sent).toHaveLength(1);
		expect(sent[0].getChild('error')?.getChild('forbidden')).toBeDefined();
		expect(events).not.toContain('message');
	});

	it('tells every remote occupant of a changed standing, the occupant with 110, and says nothing when it did not change (R7)', async () => {
		const { room, sent } = setup();
		room.addLocalOccupant({ nick: 'diego', realJid: 'diego@rc.tld/rocketchat' });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@other.tld/pc', 'bob'));
		sent.length = 0;

		room.updateStanding('alice@remote.tld', { affiliation: 'member', voice: false });
		room.updateStanding('diego@rc.tld', { affiliation: 'admin' });

		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'alice')).toMatchObject({ affiliation: 'member', role: 'visitor' });
		expect(itemSeenBy(sent, 'alice@remote.tld/pc', 'alice')).toMatchObject({ affiliation: 'member', role: 'visitor' });
		expect(statusCodes(sent.find((stanza) => stanza.attrs.to === 'alice@remote.tld/pc' && stanza.attrs.from === `${ROOM}/alice`))).toEqual([
			'110',
		]);
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'diego')).toMatchObject({ affiliation: 'admin', role: 'moderator' });

		sent.length = 0;
		room.updateStanding('alice@remote.tld', { affiliation: 'member', voice: false });
		room.updateStanding('nobody@remote.tld', { affiliation: 'owner' });
		expect(sent).toEqual([]);
	});

	it('shows a new moderator of a semi-anonymous room the real JIDs it could not see (R4, R7)', async () => {
		const { room, sent } = setup({ settings: { whois: 'moderators' }, authorizeJoin: authorizeAs({}) });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@other.tld/pc', 'bob'));
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'alice')?.jid).toBeUndefined();

		room.updateStanding('bob@other.tld', { affiliation: 'admin' });

		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'alice')?.jid).toBe('alice@remote.tld/pc');
	});

	it('tells occupants a room turned semi-anonymous and shows participants the others without their real JIDs (R4)', async () => {
		const { room, sent } = setup({ authorizeJoin: authorizeAs({ 'alice@remote.tld': { affiliation: 'admin' } }) });
		room.addLocalOccupant({ nick: 'diego', realJid: 'diego@rc.tld/rocketchat' });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@other.tld/pc', 'bob'));
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'diego')?.jid).toBe('diego@rc.tld/rocketchat');
		sent.length = 0;

		room.configure({ whois: 'moderators' });

		const notices = sent.filter((stanza) => stanza.name === 'message' && stanza.attrs.from === ROOM);
		expect(notices.map((stanza) => [stanza.attrs.to, statusCodes(stanza)])).toEqual([
			['alice@remote.tld/pc', ['173']],
			['bob@other.tld/pc', ['173']],
		]);
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'diego')?.jid).toBeUndefined();
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'alice')?.jid).toBeUndefined();
		expect(itemSeenBy(sent, 'alice@remote.tld/pc', 'bob')?.jid).toBe('bob@other.tld/pc');
	});

	it('tells occupants a room turned non-anonymous and shows everyone the real JIDs, and says nothing when the setting stays (R4)', async () => {
		const { room, sent } = setup({ settings: { whois: 'moderators' }, authorizeJoin: authorizeAs({}) });
		await room.handleJoin(join('alice@remote.tld/pc', 'alice'));
		await room.handleJoin(join('bob@other.tld/pc', 'bob'));
		sent.length = 0;

		room.configure({ whois: 'moderators', moderated: true });
		expect(sent).toEqual([]);

		room.configure({ whois: 'anyone' });

		expect(statusCodes(sent.find((stanza) => stanza.name === 'message' && stanza.attrs.to === 'bob@other.tld/pc'))).toEqual(['172']);
		expect(itemSeenBy(sent, 'bob@other.tld/pc', 'alice')?.jid).toBe('alice@remote.tld/pc');
	});
});
