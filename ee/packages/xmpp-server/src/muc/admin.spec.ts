import { parse } from 'ltx';
import type Element from 'ltx/lib/Element';

import { MucRoom } from './MucRoom';
import type { MucRoomDeps } from './MucRoom';
import { MucService } from './MucService';
import { mayChangeAffiliation, mayListAffiliation, parseAdminQuery } from './admin';
import { resolveConfig } from '../config';
import type { Logger } from '../logger';

const p = (xmlString: string): Element => parse(xmlString) as unknown as Element;

const ROOM = 'team@conference.rc.tld';
const ADMIN = 'http://jabber.org/protocol/muc#admin';

const silentLogger: Logger = {
	debug: () => undefined,
	info: () => undefined,
	warn: () => undefined,
	error: () => undefined,
	child: () => silentLogger,
};

const adminIq = (from: string, items: string, type = 'set') =>
	p(`<iq type='${type}' id='a1' from='${from}' to='${ROOM}'><query xmlns='${ADMIN}'>${items}</query></iq>`);

const join = (jid: string, nick: string) =>
	p(`<presence from='${jid}' to='${ROOM}/${nick}'><x xmlns='http://jabber.org/protocol/muc'/></presence>`);

const errorOf = (stanza: Element | undefined) => stanza?.getChild('error')?.getChildElements()[0]?.name;

/** A room where alice owns, bob is an admin, carol a member and dave a member without voice */
const setup = async (deps: Partial<MucRoomDeps> = {}) => {
	const sent: Element[] = [];
	const administer = jest.fn(async () => ({ ok: true as const }));
	const listAffiliation = jest.fn(async () => ({
		allowed: true as const,
		items: [{ jid: 'eve@else.tld', affiliation: 'outcast' as const }],
	}));
	const standings: Record<string, { affiliation: 'owner' | 'admin' | 'member'; voice?: boolean }> = {
		'alice@remote.tld': { affiliation: 'owner' },
		'bob@remote.tld': { affiliation: 'admin' },
		'carol@remote.tld': { affiliation: 'member' },
		'dave@remote.tld': { affiliation: 'member', voice: false },
	};
	const room = new MucRoom({
		roomJid: ROOM,
		send: (stanza) => sent.push(stanza),
		emit: () => undefined,
		authorizeJoin: async ({ occupantJid }) => ({ allow: true, ...standings[occupantJid.split('/')[0]] }),
		administer,
		listAffiliation,
		...deps,
	});
	for (const nick of ['alice', 'bob', 'carol', 'dave']) {
		await room.handleJoin(join(`${nick}@remote.tld/pc`, nick));
	}
	sent.length = 0;
	return { room, sent, administer, listAffiliation };
};

describe('room administration (fmn-spiral-6 managed-rooms R9, R10)', () => {
	describe('reading a request', () => {
		it('reads changes from a set and one list from a get, refusing items it cannot read', () => {
			expect(parseAdminQuery(adminIq('a@b/c', "<item nick='carol' role='none'><reason>spam</reason></item>"))).toEqual({
				kind: 'set',
				items: [{ nick: 'carol', role: 'none', reason: 'spam' }],
			});
			expect(parseAdminQuery(adminIq('a@b/c', "<item affiliation='outcast'/>", 'get'))).toEqual({ kind: 'list', affiliation: 'outcast' });
			expect(parseAdminQuery(adminIq('a@b/c', "<item nick='carol' role='none' affiliation='none'/>"))).toMatchObject({
				condition: 'bad-request',
			});
			expect(parseAdminQuery(adminIq('a@b/c', "<item nick='carol' role='king'/>"))).toMatchObject({ condition: 'bad-request' });
			expect(parseAdminQuery(adminIq('a@b/c', ''))).toMatchObject({ condition: 'bad-request' });
		});

		it('keeps the XEP-0045 ranks for affiliations and lists', () => {
			expect(mayChangeAffiliation('owner', 'owner', 'member')).toBe(true);
			expect(mayChangeAffiliation('admin', 'member', 'outcast')).toBe(true);
			expect(mayChangeAffiliation('admin', 'admin', 'outcast')).toBe(false);
			expect(mayChangeAffiliation('admin', 'member', 'admin')).toBe(false);
			expect(mayChangeAffiliation('member', 'none', 'member')).toBe(false);
			expect(mayListAffiliation('admin', 'outcast')).toBe(true);
			expect(mayListAffiliation('admin', 'owner')).toBe(false);
			expect(mayListAffiliation('owner', 'admin')).toBe(true);
		});
	});

	it('hands a moderator’s kick and voice changes to Rocket.Chat, by the occupant’s bare JID (SREQ-138, 139)', async () => {
		const { room, administer } = await setup();

		const kicked = await room.answerAdminQuery(adminIq('bob@remote.tld/pc', "<item nick='carol' role='none'><reason>spam</reason></item>"));
		const voiced = await room.answerAdminQuery(adminIq('bob@remote.tld/pc', "<item nick='dave' role='participant'/>"));
		const silenced = await room.answerAdminQuery(adminIq('bob@remote.tld/pc', "<item nick='carol' role='visitor'/>"));

		expect([kicked, voiced, silenced].map((reply) => reply.attrs.type)).toEqual(['result', 'result', 'result']);
		expect(administer.mock.calls.map(([call]) => (call as { change: unknown }).change)).toEqual([
			{ targetJid: 'carol@remote.tld', kick: true, reason: 'spam' },
			{ targetJid: 'dave@remote.tld', voice: true },
			{ targetJid: 'carol@remote.tld', voice: false },
		]);
		expect(administer).toHaveBeenCalledWith(expect.objectContaining({ roomId: 'team', requesterJid: 'bob@remote.tld/pc' }));
	});

	it('refuses role changes from anyone but a moderator, and on anyone ranked admin or above (§8.2, §8.4)', async () => {
		const { room, administer } = await setup();

		expect(errorOf(await room.answerAdminQuery(adminIq('carol@remote.tld/pc', "<item nick='dave' role='none'/>")))).toBe('forbidden');
		expect(errorOf(await room.answerAdminQuery(adminIq('stranger@else.tld/pc', "<item nick='dave' role='none'/>")))).toBe('forbidden');
		expect(errorOf(await room.answerAdminQuery(adminIq('bob@remote.tld/pc', "<item nick='alice' role='none'/>")))).toBe('not-allowed');
		expect(errorOf(await room.answerAdminQuery(adminIq('bob@remote.tld/pc', "<item nick='nobody' role='none'/>")))).toBe('item-not-found');
		expect(administer).not.toHaveBeenCalled();
	});

	it('hands a moderator grant to Rocket.Chat, which only admins and owners may ask (R9, R13, SREQ-140)', async () => {
		const { room, administer } = await setup();

		await room.answerAdminQuery(adminIq('bob@remote.tld/pc', "<item nick='carol' role='moderator'/>"));
		expect(administer).toHaveBeenCalledWith(expect.objectContaining({ change: { targetJid: 'carol@remote.tld', moderator: true } }));

		expect(errorOf(await room.answerAdminQuery(adminIq('carol@remote.tld/pc', "<item nick='dave' role='moderator'/>")))).toBe('forbidden');
		expect(administer).toHaveBeenCalledTimes(1);
	});

	it('hands affiliation changes to Rocket.Chat, and removes a banned occupant at once with 301 (SREQ-141, 142, 144, 145)', async () => {
		const { room, sent, administer } = await setup();

		const reply = await room.answerAdminQuery(
			adminIq(
				'bob@remote.tld/pc',
				"<item jid='carol@remote.tld/laptop' affiliation='outcast'/><item jid='frank@else.tld' affiliation='member'/>",
			),
		);

		expect(reply.attrs.type).toBe('result');
		expect(administer.mock.calls.map(([call]) => (call as { change: unknown }).change)).toEqual([
			{ targetJid: 'carol@remote.tld', affiliation: 'outcast' },
			{ targetJid: 'frank@else.tld', affiliation: 'member' },
		]);
		expect(room.findOccupantByJid('carol@remote.tld')).toBeUndefined();
		const notice = sent.find((stanza) => stanza.attrs.to === 'alice@remote.tld/pc' && stanza.attrs.from === `${ROOM}/carol`);
		expect(notice?.attrs.type).toBe('unavailable');
		expect(notice?.getChild('x')?.getChild('status')?.attrs.code).toBe('301');
	});

	it('answers with the condition Rocket.Chat refused a change with, and stops there', async () => {
		const administer = jest.fn(async () => ({ ok: false as const, condition: 'not-allowed' as const }));
		const { room } = await setup({ administer });

		const reply = await room.answerAdminQuery(
			adminIq(
				'bob@remote.tld/pc',
				"<item jid='carol@remote.tld' affiliation='outcast'/><item jid='dave@remote.tld' affiliation='outcast'/>",
			),
		);

		expect(errorOf(reply)).toBe('not-allowed');
		expect(administer).toHaveBeenCalledTimes(1);
		expect(room.findOccupantByJid('carol@remote.tld')).toBeDefined();
	});

	it('gives the voice list to moderators and the moderator list to admins, from the room itself (§8.5, §9.8)', async () => {
		const { room } = await setup();

		const voice = await room.answerAdminQuery(adminIq('bob@remote.tld/pc', "<item role='participant'/>", 'get'));
		expect(
			voice
				.getChild('query')
				?.getChildren('item')
				.map((item) => item.attrs.nick),
		).toEqual(['carol']);
		const moderators = await room.answerAdminQuery(adminIq('alice@remote.tld/pc', "<item role='moderator'/>", 'get'));
		expect(
			moderators
				.getChild('query')
				?.getChildren('item')
				.map((item) => item.attrs.nick),
		).toEqual(['alice', 'bob']);
		expect(errorOf(await room.answerAdminQuery(adminIq('carol@remote.tld/pc', "<item role='participant'/>", 'get')))).toBe('forbidden');
	});

	it('asks Rocket.Chat for an affiliation list, which decides who may read it (§9.2)', async () => {
		const { room, listAffiliation } = await setup();

		const reply = await room.answerAdminQuery(adminIq('bob@remote.tld/pc', "<item affiliation='outcast'/>", 'get'));

		expect(listAffiliation).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'bob@remote.tld/pc', affiliation: 'outcast' });
		expect(reply.getChild('query')?.getChild('item')?.attrs).toEqual({ affiliation: 'outcast', jid: 'eve@else.tld' });
	});

	it('lets moderators change the subject through Rocket.Chat, and refuses anyone else (R10, SREQ-137)', async () => {
		const changeSubject = jest.fn(async () => true);
		const { room, sent } = await setup({ changeSubject });
		const subject = (from: string) => p(`<message from='${from}' to='${ROOM}' type='groupchat'><subject>New plan</subject></message>`);

		await room.handleGroupchatMessage(subject('bob@remote.tld/pc'));
		expect(changeSubject).toHaveBeenCalledWith({ roomId: 'team', requesterJid: 'bob@remote.tld/pc', subject: 'New plan' });
		expect(sent).toEqual([]);

		await room.handleGroupchatMessage(subject('carol@remote.tld/pc'));
		expect(changeSubject).toHaveBeenCalledTimes(1);
		expect(errorOf(sent[0])).toBe('forbidden');

		changeSubject.mockResolvedValueOnce(false);
		await room.handleGroupchatMessage(subject('alice@remote.tld/pc'));
		expect(errorOf(sent[1])).toBe('forbidden');
	});

	it('answers no admin request, and takes no subject, unless room administration is on', async () => {
		const config = (roomAdministration: boolean) =>
			resolveConfig({
				domain: 'rc.tld',
				requireTls: false,
				logger: silentLogger,
				roomAdministration,
				delegates: { administerRoom: async () => ({ ok: true }), listRoomAffiliation: async () => ({ allowed: true, items: [] }) },
			});
		const query = adminIq('alice@remote.tld/pc', "<item affiliation='member'/>", 'get');
		const service = (roomAdministration: boolean) => {
			const muc = new MucService({
				config: config(roomAdministration),
				events: { emit: () => undefined } as never,
				logger: silentLogger,
				send: () => undefined,
			});
			muc.createRoom({ roomId: 'team', public: true });
			return muc;
		};

		expect(errorOf(await service(false).answerAdminQuery(query))).toBe('service-unavailable');
		expect((await service(true).answerAdminQuery(query))?.attrs.type).toBe('result');
	});
});
